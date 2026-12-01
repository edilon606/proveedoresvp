import { pageHead } from "@/lib/page-head";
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
import { ArrowLeft, ShieldCheck, PauseCircle, PlayCircle, Trash2 } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/suppliers/$id")({
  head: () => pageHead("Detalle de proveedor — Compras", "Información y estado del proveedor seleccionado."),
  component: SupplierDetailPage,
});

type SupplierEstado = "pendiente" | "aprobado" | "licitante" | "rechazado" | "inactivo";

interface SupplierRow {
  id: string; nombre: string; apellido: string; email: string; empresa: string | null;
  rfc: string | null; telefono: string | null; estado: SupplierEstado;
  created_at: string;
}

const STATUS_LABEL: Record<string, string> = {
  aprobado: "Proveedor Aprobado",
  licitante: "Licitante",
  inactivo: "Inactivo",
  pendiente: "Pendiente",
  rechazado: "Inactivo",
};

function SupplierDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { canManageSuppliers, isAdmin } = usePermissions();
  const [data, setData] = useState<SupplierRow | null>(null);
  const [loading, setLoading] = useState(true);

  const [empresa, setEmpresa] = useState("");
  const [rfc, setRfc] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const reload = () => {
    setLoading(true);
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
  };

  useEffect(() => {
    if (!canManageSuppliers) return;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (rpc: "promote_supplier_to_approved" | "set_supplier_inactive" | "set_supplier_licitante", confirmMsg: string, successMsg: string) => {
    if (!confirm(confirmMsg)) return;
    setActionLoading(true);
    const { error } = await supabase.rpc(rpc, { _supplier_id: id });
    setActionLoading(false);
    if (error) { toast.error(error.message); return; }
    toast.success(successMsg);
    reload();
  };

  if (loading) return <div className="text-muted-foreground">Cargando…</div>;
  if (!data) return <div className="text-muted-foreground">Proveedor no encontrado.</div>;

  const statusBadge = () => {
    const map: Record<string, string> = {
      pendiente: "bg-warning/15 text-warning-foreground border-warning/40",
      licitante: "bg-chart-5/15 text-chart-5 border-chart-5/40",
      aprobado: "bg-success/15 text-success border-success/40",
      rechazado: "bg-muted text-muted-foreground border-muted",
      inactivo: "bg-muted text-muted-foreground border-muted",
    };
    return <Badge variant="outline" className={`capitalize ${map[data.estado]}`}>{STATUS_LABEL[data.estado] ?? data.estado}</Badge>;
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

      {isAdmin && (
        <Card>
          <CardHeader><CardTitle>Acciones de administrador</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(data.estado === "licitante" || data.estado === "inactivo" || data.estado === "pendiente" || data.estado === "rechazado") && (
              <Button
                onClick={() => runAction(
                  "promote_supplier_to_approved",
                  `¿Convertir a ${data.empresa ?? data.email} en Proveedor Aprobado?`,
                  "Proveedor promovido a Aprobado",
                )}
                disabled={actionLoading}
              >
                <ShieldCheck className="h-4 w-4 mr-1.5" /> Convertir en Proveedor Aprobado
              </Button>
            )}
            {data.estado !== "inactivo" && (
              <Button
                variant="outline"
                onClick={() => runAction(
                  "set_supplier_inactive",
                  `¿Marcar como Inactivo a ${data.empresa ?? data.email}? Ya no podrá ver licitaciones ni enviar cotizaciones.`,
                  "Proveedor marcado como Inactivo",
                )}
                disabled={actionLoading}
              >
                <PauseCircle className="h-4 w-4 mr-1.5" /> Marcar Inactivo
              </Button>
            )}
            {data.estado === "inactivo" && (
              <Button
                variant="outline"
                onClick={() => runAction(
                  "set_supplier_licitante",
                  `¿Reactivar a ${data.empresa ?? data.email} como Licitante?`,
                  "Proveedor reactivado como Licitante",
                )}
                disabled={actionLoading}
              >
                <PlayCircle className="h-4 w-4 mr-1.5" /> Reactivar como Licitante
              </Button>
            )}
            <Button
              variant="destructive"
              onClick={async () => {
                if (!confirm("¿Estás seguro de eliminar este proveedor?")) return;
                setActionLoading(true);
                const { error } = await supabase.rpc("admin_delete_user", { _user_id: id });
                setActionLoading(false);
                if (error) { toast.error(error.message); return; }
                toast.success("Proveedor eliminado");
                navigate({ to: "/suppliers" });
              }}
              disabled={actionLoading}
            >
              <Trash2 className="h-4 w-4 mr-1.5" /> Eliminar proveedor
            </Button>
            <p className="w-full text-xs text-muted-foreground">
              La promoción no crea un usuario nuevo: actualiza el mismo registro y conserva todo su historial de cotizaciones.
            </p>
          </CardContent>
        </Card>
      )}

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

