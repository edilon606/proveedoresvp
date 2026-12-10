import { useState } from "react";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PhoneVerifier } from "./PhoneVerifier";

export function ExistingPhoneGate({ canSkip, onSkip }: { canSkip: boolean; onSkip: () => void }) {
  const { refresh, signOut } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!token) return;
    setSaving(true);
    const { error } = await supabase.rpc("claim_verified_phone", { _token: token });
    setSaving(false);
    if (error) { toast.error(error.message); setToken(null); return; }
    toast.success("Tu celular quedó verificado");
    await refresh();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Verifica tu celular</CardTitle>
          <CardDescription>Por seguridad, todas las cuentas deben tener un teléfono celular verificado por SMS antes de continuar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <PhoneVerifier verified={!!token} onVerified={(t) => setToken(t)} />
          <Button className="w-full" disabled={!token || saving} onClick={save}>{saving ? "Guardando…" : "Continuar"}</Button>
          <div className="flex justify-between">
            <Button variant="ghost" size="sm" onClick={() => signOut()}>Cerrar sesión</Button>
            {canSkip && <Button variant="ghost" size="sm" onClick={onSkip}>Más tarde</Button>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
