import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { recoverFirstAdminIfNeeded } from "@/lib/admin-recovery";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";

export type AppRole = "admin" | "compras" | "proveedor";
export type UserStatus = "pendiente" | "aprobado" | "licitante" | "rechazado" | "inactivo";

export interface Profile {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  rol: AppRole;
  estado: UserStatus;
  empresa: string | null;
  rfc: string | null;
  telefono: string | null;
  telefono_verificado?: string | null;
  telefono_verificado_at?: string | null;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (uid: string | null) => {
    if (!uid) {
      setProfile(null);
      return;
    }
    const { data } = await supabase
      .from("profiles")
      .select("id,nombre,apellido,email,rol,estado,empresa,rfc,telefono,telefono_verificado,telefono_verificado_at")
      .eq("id", uid)
      .maybeSingle();
    setProfile((data as Profile | null) ?? null);
  };

  useEffect(() => {
    let mounted = true;
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!mounted) return;
      setSession(s);
      // Only react to identity-changing events. Ignore TOKEN_REFRESHED / INITIAL_SESSION
      // to avoid duplicate fetches and race conditions that leave the UI stuck loading.
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setTimeout(async () => {
        if (event === "SIGNED_IN" && s?.user) {
          await recoverFirstAdminIfNeeded();
        }
        await loadProfile(s?.user?.id ?? null);
      }, 0);
    });
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      try {
        if (data.session?.user) await recoverFirstAdminIfNeeded();
        await loadProfile(data.session?.user?.id ?? null);
      } finally {
        if (mounted) setLoading(false);
      }
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  const refresh = async () => {
    if (session?.user) await recoverFirstAdminIfNeeded();
    await loadProfile(session?.user?.id ?? null);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, profile, loading, refresh, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
