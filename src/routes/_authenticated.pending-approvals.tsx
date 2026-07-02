import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, FileText, Image as ImageIcon, ClipboardCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/pending-approvals")({
  head: () => ({ meta: [{ title: "Aprobaciones pendientes" }] }),
  component: PendingApprovalsPage,
});

interface PendingRow {
  quote_id: string; tender_id: string; material_nombre: string;
  supplier_id: string; supplier_nombre: string;
  precio_unitario: number; precio_total: number; tiempo_entrega_dias: number;
  archivo_url: string | null; foto_url: string | null;
  comentarios_recomendacion: string | null;
  recomendado_por: string | null; recomendado_por_nombre: string | null;
  recomendado_at: string | null;
}

const money = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

function PendingApprovalsPage() {
  const { isAdmin } = usePermissions();
  const [rows, setRows] = useState<PendingRow[] | null>(null);
  const [approving, setApproving] = useState<PendingRow | null>(null);
  const [rejecting, setRejecting] = useState<PendingRow | null>(null);
  const [motivo, setMotivo] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [lugar, setLugar] = useState("");
  const [contacto, setContacto] = useState("");
  const [obs, setObs] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("list_pending_approvals");
    if (error) { toast.error(error.message); return; }
    setRows((data as PendingRow[]) ?? []);
  }, []);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  const openArchivo = async (path: string) => {
    const { data, error } = await supabase.storage.from("cotizaciones").createSignedUrl(path, 60);
    if (error || !data) { toast.error(error?.message ?? "No se pudo abrir"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const approve = async () => {
    if (!approving) return;
    if (!fecha || !hora) { toast.error("Fecha y hora son obligatorias"); return; }
    setSaving(true);
    const { error } = await supabase.rpc("approve_recommendation", {
      _quote_id: approving.quote_id, _fecha: fecha, _hora: hora,
      _lugar: lugar, _contacto: contacto, _observaciones: obs,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Aprobado. Cita agendada.");
    setApproving(null); setFecha(""); setHora(""); setLugar(""); setContacto(""); setObs("");
    await load();
  };

  const reject = async () => {
    if (!rejecting) return;
    if (!motivo.trim()) { toast.error("Debes capturar un motivo"); return; }
    setSaving(true);
    const { error } = await supabase.rpc("reject_recommendation", { _quote_id: rejecting.quote_id, _motivo: motivo });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Recomendación rechazada");
    setRejecting(null); setMotivo("");
    await load();
  };

  if (!isAdmin) return <div className="text-muted-foreground">Solo administradores.</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><ClipboardCheck className="h-7 w-7" /> Aprobaciones pendientes</h1>
        <p className="text-muted-foreground">Revisa recomendaciones de Compras y agenda una cita.</p>
      </div>

      {rows === null && <p className="text-muted-foreground">Cargando…</p>}
      {rows?.length === 0 && <Card><CardContent className="py-8 text-center text-muted-foreground">No hay solicitudes pendientes.</CardContent></Card>}

      <div className="grid gap-4">
        {rows?.map((r) => (
          <Card key={r.quote_id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <CardTitle className="text-xl">{r.material_nombre}</CardTitle>
                  <p className="text-sm text-muted-foreground">Proveedor: <span className="font-medium">{r.supplier_nombre}</span></p>
                </div>
                <Badge variant="outline">Pendiente</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div><span className="text-muted-foreground">Precio unitario: </span><span className="font-medium">{money(r.precio_unitario)}</span></div>
                <div><span className="text-muted-foreground">Precio total: </span><span className="font-medium">{money(r.precio_total)}</span></div>
                <div><span className="text-muted-foreground">Entrega: </span><span className="font-medium">{r.tiempo_entrega_dias} días</span></div>
                <div><span className="text-muted-foreground">Recomendó: </span><span className="font-medium">{r.recomendado_por_nombre ?? "—"}</span></div>
              </div>
              {r.comentarios_recomendacion && (
                <div className="text-sm bg-muted/40 border rounded-md p-3">
                  <div className="text-xs text-muted-foreground mb-1">Comentarios de Compras:</div>
                  {r.comentarios_recomendacion}
                </div>
              )}
              <div className="flex gap-2 flex-wrap">
                {r.foto_url && <Button size="sm" variant="outline" onClick={() => openArchivo(r.foto_url!)}><ImageIcon className="h-4 w-4 mr-1.5" /> Foto</Button>}
                {r.archivo_url && <Button size="sm" variant="outline" onClick={() => openArchivo(r.archivo_url!)}><FileText className="h-4 w-4 mr-1.5" /> PDF</Button>}
                <Button size="sm" variant="outline" asChild><Link to="/tenders/$id" params={{ id: r.tender_id }}>Ver licitación</Link></Button>
              </div>
              <div className="flex gap-2 pt-2 border-t">
                <Button onClick={() => setApproving(r)}><CheckCircle2 className="h-4 w-4 mr-1.5" /> Aprobar y agendar</Button>
                <Button variant="destructive" onClick={() => setRejecting(r)}><XCircle className="h-4 w-4 mr-1.5" /> Rechazar</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!approving} onOpenChange={(o) => { if (!o) setApproving(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Agendar cita con {approving?.supplier_nombre}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Fecha</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Hora</Label><Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></div>
            </div>
            <div className="space-y-1.5"><Label>Lugar</Label><Input value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Oficinas centrales, sala 3…" /></div>
            <div className="space-y-1.5"><Label>Persona de contacto</Label><Input value={contacto} onChange={(e) => setContacto(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Observaciones</Label><Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproving(null)}>Cancelar</Button>
            <Button onClick={approve} disabled={saving}>{saving ? "Guardando…" : "Aprobar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejecting} onOpenChange={(o) => { if (!o) setRejecting(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Rechazar recomendación</DialogTitle></DialogHeader>
          <div className="space-y-1.5">
            <Label>Motivo del rechazo</Label>
            <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={reject} disabled={saving}>{saving ? "Guardando…" : "Rechazar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
