import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";

export type AppRole = "admin" | "compras" | "proveedor";
export type UserStatus = "pendiente" | "aprobado" | "rechazado";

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
}

export async function recoverFirstAdminIfNeeded() {
  const { data, error } = await supabase.rpc("recover_first_admin");
  if (error) {
    console.error("Error al validar recuperación del primer administrador:", error.message);
    return;
  }

  const result = data?.[0];
  console.info("Administradores aprobados encontrados:", result?.approved_admins ?? 0);
  if (result?.recovered) {
    console.info("Administrador recuperado automáticamente.");
  }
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
      .select("id,nombre,apellido,email,rol,estado,empresa,rfc,telefono")
      .eq("id", uid)
      .maybeSingle();
    setProfile((data as Profile | null) ?? null);
  };

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Defer DB call to avoid deadlock inside listener
      setTimeout(async () => {
        await recoverFirstAdminIfNeeded();
        await loadProfile(s?.user?.id ?? null);
      }, 0);
    });
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await recoverFirstAdminIfNeeded();
      loadProfile(data.session?.user?.id ?? null).finally(() => setLoading(false));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = async () => {
    await recoverFirstAdminIfNeeded();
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
