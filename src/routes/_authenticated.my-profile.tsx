import { pageHead } from "@/lib/page-head";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/my-profile")({
  head: () => pageHead("Mi perfil — Compras", "Información de contacto de tu cuenta de proveedor."),
  component: MyProfile,
});

function MyProfile() {
  const { profile, refresh } = useAuth();
  const [telefono, setTelefono] = useState(profile?.telefono ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  if (!profile) return null;
  if (profile.rol !== "proveedor") return <Navigate to="/dashboard" />;

  const saveContact = async () => {
    try {
      z.object({
        telefono: z.string().trim().min(7, "Teléfono requerido").max(20),
        email: z.string().trim().email("Correo inválido"),
      }).parse({ telefono, email });
      setSaving(true);
      const { error } = await supabase.from("profiles").update({
        telefono: telefono.trim(), email: email.trim(),
      }).eq("id", profile.id);
      if (error) throw error;
      if (email.trim() !== profile.email) {
        const { error: e2 } = await supabase.auth.updateUser({ email: email.trim() });
        if (e2) throw e2;
      }
      await refresh();
      toast.success("Datos actualizados");
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const changePassword = async () => {
    try {
      z.object({ pass: z.string().min(8, "Mínimo 8 caracteres"), pass2: z.string() })
        .refine((d) => d.pass === d.pass2, { message: "Las contraseñas no coinciden", path: ["pass2"] })
        .parse({ pass, pass2 });
      setChangingPw(true);
      const { error } = await supabase.auth.updateUser({ password: pass });
      if (error) throw error;
      toast.success("Contraseña actualizada");
      setPass(""); setPass2("");
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally { setChangingPw(false); }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Mi perfil</h1>
        <p className="text-muted-foreground">{profile.empresa ?? "—"}</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Datos de contacto</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5"><Label>Empresa</Label><Input value={profile.empresa ?? ""} disabled /></div>
          <div className="space-y-1.5"><Label>RFC</Label><Input value={profile.rfc ?? ""} disabled /></div>
          <div className="space-y-1.5"><Label>Nombre</Label><Input value={profile.nombre} disabled /></div>
          <div className="space-y-1.5"><Label>Apellido</Label><Input value={profile.apellido} disabled /></div>
          <div className="space-y-1.5"><Label>Teléfono</Label><Input value={telefono} onChange={(e) => setTelefono(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Correo</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="md:col-span-2 flex justify-end">
            <Button onClick={saveContact} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Cambiar contraseña</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5"><Label>Nueva contraseña</Label><Input type="password" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Confirmar</Label><Input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} /></div>
          <div className="md:col-span-2 flex justify-end">
            <Button onClick={changePassword} disabled={changingPw}>{changingPw ? "Actualizando…" : "Actualizar contraseña"}</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
