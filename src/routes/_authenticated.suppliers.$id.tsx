import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/suppliers/$id")({
  head: () => ({ meta: [{ title: "Proveedor — Compras" }] }),
  component: SupplierDetailPage,
});

interface SupplierRow {
  id: string; nombre: string; apellido: string; email: string; empresa: string | null;
  rfc: string | null; telefono: string | null; estado: "pendiente" | "aprobado" | "rechazado";
  created_at: string;
}

function SupplierDetailPage() {
  const { id } = Route.useParams();
  const { canManageSuppliers } = usePermissions();
  const [data, setData] = useState<SupplierRow | null>(null);
  const [loading, setLoading] = useState(true);

  const [empresa, setEmpresa] = useState("");
  const [rfc, setRfc] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canManageSuppliers) return;
    supabase.rpc("list_suppliers").then(({ data: list, error }) => {
      if (error) { toast.error(error.message); setLoading(false); return; }
      const s = (list as SupplierRow[]).find((x) => x.id === id) ?? null;
      setData(s);
      if (s) {
        setEmpresa(s.empresa ?? ""); setRfc(s.rfc ?? ""); setNombre(s.nombre);
        setApellido(s.apellido); setTelefono(s.telefono ?? ""); setEmail(s.email);
      }
      setLoading(false);
    });
  }, [id, canManageSuppliers]);

  if (!canManageSuppliers) return <Navigate to="/dashboard" />;

  const save = async () => {
    try {
      z.object({
        empresa: z.string().trim().min(1, "Empresa requerida").max(120),
        rfc: z.string().trim().min(1, "RFC requerido").max(20),
        nombre: z.string().trim().min(1, "Nombre requerido").max(80),
        apellido: z.string().trim().min(1, "Apellido requerido").max(80),
        telefono: z.string().trim().min(7, "Teléfono requerido").max(20),
        email: z.string().trim().email("Correo inválido"),
      }).parse({ empresa, rfc, nombre, apellido, telefono, email });

      setSaving(true);
      const { error } = await supabase.from("profiles").update({
        empresa: empresa.trim(), rfc: rfc.trim(), nombre: nombre.trim(),
        apellido: apellido.trim(), telefono: telefono.trim(), email: email.trim(),
      }).eq("id", id);
      if (error) throw error;
      toast.success("Proveedor actualizado");
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.errors[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-muted-foreground">Cargando…</div>;
  if (!data) return <div className="text-muted-foreground">Proveedor no encontrado.</div>;

  const statusBadge = () => {
    const map: Record<string, string> = {
      pendiente: "bg-warning/15 text-warning-foreground border-warning/40",
      aprobado: "bg-success/15 text-success border-success/40",
      rechazado: "bg-destructive/15 text-destructive border-destructive/40",
    };
    const labels: Record<string, string> = { aprobado: "Activo", pendiente: "Pendiente", rechazado: "Rechazado" };
    return <Badge variant="outline" className={`capitalize ${map[data.estado]}`}>{labels[data.estado]}</Badge>;
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <Link to="/suppliers" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-4 w-4" /> Volver
        </Link>
      </div>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{data.empresa ?? "—"}</h1>
          <p className="text-muted-foreground">Perfil del proveedor</p>
        </div>
        {statusBadge()}
      </div>

      <Card>
        <CardHeader><CardTitle>Datos del proveedor</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5"><Label>Empresa</Label><Input value={empresa} onChange={(e) => setEmpresa(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>RFC</Label><Input value={rfc} onChange={(e) => setRfc(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Nombre contacto</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Apellido contacto</Label><Input value={apellido} onChange={(e) => setApellido(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Teléfono</Label><Input value={telefono} onChange={(e) => setTelefono(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Correo</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="md:col-span-2 flex justify-end">
            <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
