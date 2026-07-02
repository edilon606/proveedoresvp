import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CalendarDays, CheckCircle2, Clock, UserCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({ meta: [{ title: "Citas" }] }),
  component: AppointmentsPage,
});

type EstadoCita = "pendiente" | "confirmada" | "reagendada" | "realizada" | "cancelada";
interface Appointment {
  id: string; tender_id: string; quote_id: string; supplier_id: string;
  fecha: string; hora: string; lugar: string | null; contacto: string | null;
  observaciones: string | null; estado: EstadoCita;
}
interface SupplierLite {
  id: string; nombre: string; apellido: string; empresa: string | null;
  estado: string; telefono: string | null; email: string | null;
}

const badgeCls: Record<EstadoCita, string> = {
  pendiente: "bg-muted text-muted-foreground",
  confirmada: "bg-success/15 text-success border-success/40",
  reagendada: "bg-warning/15 text-warning border-warning/40",
  realizada: "bg-primary/15 text-primary border-primary/40",
  cancelada: "bg-destructive/15 text-destructive border-destructive/40",
};

interface PendingScheduleRow {
  quote_id: string; tender_id: string; supplier_id: string;
  material_nombre: string;
  aprobado_at: string | null;
}

function AppointmentsPage() {
  const { isAdmin, isCompras } = usePermissions();
  const canManage = isAdmin || isCompras;
  const canSchedule = isCompras || isAdmin;
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [suppliers, setSuppliers] = useState<Record<string, SupplierLite>>({});
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [f, setF] = useState({ fecha: "", hora: "", lugar: "", contacto: "", obs: "" });
  const [saving, setSaving] = useState(false);
  const [pendingSchedule, setPendingSchedule] = useState<PendingScheduleRow[]>([]);
  const [scheduling, setScheduling] = useState<PendingScheduleRow | null>(null);

  const loadSuppliersFor = useCallback(async (ids: string[]): Promise<Record<string, SupplierLite>> => {
    if (ids.length === 0) return {};
    const { data, error } = await supabase.rpc("list_suppliers");
    if (error) return {};
    const map: Record<string, SupplierLite> = {};
    const wanted = new Set(ids);
    ((data as Array<{ id: string; nombre: string; apellido: string; email: string | null; empresa: string | null; telefono: string | null; estado: string }>) ?? [])
      .filter((s) => wanted.has(s.id))
      .forEach((s) => {
        map[s.id] = {
          id: s.id, nombre: s.nombre, apellido: s.apellido, empresa: s.empresa,
          estado: s.estado, telefono: s.telefono, email: s.email,
        };
      });
    return map;
  }, []);

  const loadPendingSchedule = useCallback(async (): Promise<string[]> => {
    const { data: quotes, error } = await supabase
      .from("tender_quotes")
      .select("id, tender_id, supplier_id, aprobado_at")
      .eq("aprobacion_estado", "aprobada")
      .order("aprobado_at", { ascending: false });
    if (error) return [];
    const list = (quotes as { id: string; tender_id: string; supplier_id: string; aprobado_at: string | null }[]) ?? [];
    if (list.length === 0) { setPendingSchedule([]); return []; }
    const qIds = list.map((q) => q.id);
    const tIds = Array.from(new Set(list.map((q) => q.tender_id)));
    const [apptsR, tendersR] = await Promise.all([
      supabase.from("supplier_appointments").select("quote_id").in("quote_id", qIds),
      supabase.from("tenders").select("id, material_id, materials:materials(nombre)").in("id", tIds),
    ]);
    const withAppt = new Set(((apptsR.data as { quote_id: string }[]) ?? []).map((a) => a.quote_id));
    const tMap = new Map<string, string>();
    ((tendersR.data as { id: string; materials: { nombre: string } | null }[]) ?? []).forEach((t) => {
      tMap.set(t.id, t.materials?.nombre ?? "—");
    });
    const filtered = list.filter((q) => !withAppt.has(q.id));
    setPendingSchedule(filtered.map((q) => ({
      quote_id: q.id, tender_id: q.tender_id, supplier_id: q.supplier_id,
      material_nombre: tMap.get(q.tender_id) ?? "—",
      aprobado_at: q.aprobado_at,
    })));
    return filtered.map((q) => q.supplier_id);
  }, []);


  const load = useCallback(async () => {
    const { data, error } = await supabase.from("supplier_appointments").select("*").order("fecha").order("hora");
    if (error) { toast.error(error.message); return; }
    const list = (data as Appointment[]) ?? [];
    setRows(list);
    const pendingIds = await loadPendingSchedule();
    const allIds = Array.from(new Set([...list.map((a) => a.supplier_id), ...pendingIds]));
    const map = await loadSuppliersFor(allIds);
    setSuppliers(map);
  }, [loadPendingSchedule, loadSuppliersFor]);

  useEffect(() => { if (canManage) load(); }, [canManage, load]);


  const label = (id: string) => {
    const s = suppliers[id];
    return s ? (s.empresa || `${s.nombre} ${s.apellido}`) : "—";
  };

  const grouped = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    (rows ?? []).forEach((a) => {
      const list = map.get(a.fecha) ?? [];
      list.push(a);
      map.set(a.fecha, list);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rows]);

  const openEdit = (a: Appointment) => {
    setEditing(a);
    setF({ fecha: a.fecha, hora: a.hora.slice(0, 5), lugar: a.lugar ?? "", contacto: a.contacto ?? "", obs: a.observaciones ?? "" });
  };

  const saveReschedule = async () => {
    if (!editing) return;
    setSaving(true);
    const { error } = await supabase.rpc("reschedule_appointment", {
      _id: editing.id, _fecha: f.fecha, _hora: f.hora,
      _lugar: f.lugar, _contacto: f.contacto, _observaciones: f.obs,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Cita reagendada. El proveedor será notificado.");
    setEditing(null);
    await load();
  };

  const complete = async (a: Appointment) => {
    if (!confirm("¿Marcar la cita como REALIZADA?")) return;
    const { error } = await supabase.rpc("complete_appointment", { _id: a.id, _comentarios: undefined });
    if (error) { toast.error(error.message); return; }
    toast.success("Cita marcada como realizada");
    await load();
  };

  const cancel = async (a: Appointment) => {
    if (!confirm("¿Cancelar esta cita?")) return;
    const { error } = await supabase.rpc("cancel_appointment", { _id: a.id, _comentarios: undefined });
    if (error) { toast.error(error.message); return; }
    toast.success("Cita cancelada");
    await load();
  };

  const convert = async (a: Appointment) => {
    if (!confirm(`¿Convertir a ${label(a.supplier_id)} en Proveedor Aprobado?`)) return;
    const { error } = await supabase.rpc("convert_supplier_after_visit", { _appointment_id: a.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Proveedor Aprobado. Añadido al catálogo oficial.");
    await load();
  };

  const openSchedule = (r: PendingScheduleRow) => {
    setScheduling(r);
    setF({ fecha: "", hora: "", lugar: "", contacto: "", obs: "" });
  };

  const saveSchedule = async () => {
    if (!scheduling) return;
    if (!f.fecha || !f.hora) { toast.error("Fecha y hora son obligatorias"); return; }
    setSaving(true);
    const { error } = await supabase.rpc("schedule_appointment", {
      _quote_id: scheduling.quote_id, _fecha: f.fecha, _hora: f.hora,
      _lugar: f.lugar, _contacto: f.contacto, _observaciones: f.obs,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Cita agendada. El proveedor será notificado.");
    setScheduling(null);
    await load();
  };

  if (!canManage) return <div className="text-muted-foreground">Solo Administrador y Compras.</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><CalendarDays className="h-7 w-7" /> Calendario de citas</h1>
        <p className="text-muted-foreground">Compras agenda la primera cita tras la aprobación del Administrador. Reagenda o marca como realizada según avance.</p>
      </div>

      {pendingSchedule.length > 0 && (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5 text-warning" /> Pendientes de agendar ({pendingSchedule.length})
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Recomendaciones aprobadas por el Administrador. {canSchedule ? "Agenda la primera cita con el proveedor." : ""}
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Insumo</TableHead>
                    <TableHead>Proveedor</TableHead>
                    <TableHead>Aprobada</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingSchedule.map((r) => {
                    const sup = suppliers[r.supplier_id];
                    const nombre = sup ? `${sup.nombre} ${sup.apellido}`.trim() : "";
                    return (
                    <TableRow key={r.quote_id}>
                      <TableCell className="font-medium">{r.material_nombre}</TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <div className="font-medium">{sup?.empresa || nombre || "—"}</div>
                          {sup?.empresa && nombre && <div className="text-xs text-muted-foreground">{nombre}</div>}
                          {sup?.telefono && <div className="text-xs text-muted-foreground">📞 <a href={`tel:${sup.telefono}`} className="hover:underline">{sup.telefono}</a></div>}
                          {sup?.email && <div className="text-xs text-muted-foreground">✉️ <a href={`mailto:${sup.email}`} className="hover:underline">{sup.email}</a></div>}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.aprobado_at ? new Date(r.aprobado_at).toLocaleDateString("es-MX") : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1 flex-wrap">
                          <Button size="sm" variant="ghost" asChild><Link to="/tenders/$id" params={{ id: r.tender_id }}>Ver licitación</Link></Button>
                          {canSchedule && (
                            <Button size="sm" onClick={() => openSchedule(r)}>
                              <CalendarDays className="h-4 w-4 mr-1" /> Agendar cita
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {rows === null && <p className="text-muted-foreground">Cargando…</p>}
      {rows?.length === 0 && pendingSchedule.length === 0 && <Card><CardContent className="py-8 text-center text-muted-foreground">Sin citas registradas.</CardContent></Card>}


      {grouped.map(([fecha, list]) => (
        <Card key={fecha}>
          <CardHeader><CardTitle className="text-lg">{new Date(fecha + "T00:00:00").toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hora</TableHead>
                    <TableHead>Proveedor</TableHead>
                    <TableHead>Lugar</TableHead>
                    <TableHead>Contacto del proveedor</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((a) => {
                    const sup = suppliers[a.supplier_id];
                    const isLic = sup?.estado === "licitante";
                    const nombre = sup ? `${sup.nombre} ${sup.apellido}`.trim() : "";
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium align-top"><Clock className="h-3.5 w-3.5 inline mr-1" />{a.hora.slice(0, 5)}</TableCell>
                        <TableCell className="align-top">
                          <div className="space-y-0.5">
                            <div className="font-medium">{sup?.empresa || nombre || "—"}</div>
                            {sup?.empresa && nombre && <div className="text-xs text-muted-foreground">{nombre}</div>}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground align-top">{a.lugar ?? "—"}</TableCell>
                        <TableCell className="text-sm align-top">
                          <div className="space-y-0.5">
                            {sup?.telefono
                              ? <div className="text-muted-foreground">📞 <a href={`tel:${sup.telefono}`} className="hover:underline">{sup.telefono}</a></div>
                              : <div className="text-muted-foreground">📞 —</div>}
                            {sup?.email
                              ? <div className="text-muted-foreground">✉️ <a href={`mailto:${sup.email}`} className="hover:underline">{sup.email}</a></div>
                              : <div className="text-muted-foreground">✉️ —</div>}
                          </div>
                        </TableCell>
                        <TableCell><Badge variant="outline" className={badgeCls[a.estado]}>{a.estado}</Badge></TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1 flex-wrap">
                            <Button size="sm" variant="ghost" asChild><Link to="/tenders/$id" params={{ id: a.tender_id }}>Ver licitación</Link></Button>
                            {a.estado !== "realizada" && a.estado !== "cancelada" && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => openEdit(a)}>Reagendar</Button>
                                <Button size="sm" onClick={() => complete(a)}><CheckCircle2 className="h-4 w-4 mr-1" /> Realizada</Button>
                                <Button size="sm" variant="ghost" onClick={() => cancel(a)}>Cancelar</Button>
                              </>
                            )}
                            {a.estado === "realizada" && isLic && (
                              <Button size="sm" onClick={() => convert(a)}><UserCheck className="h-4 w-4 mr-1" /> Convertir a Proveedor Aprobado</Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reagendar cita</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Fecha</Label><Input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Hora</Label><Input type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></div>
            </div>
            <div className="space-y-1.5"><Label>Lugar</Label><Input value={f.lugar} onChange={(e) => setF({ ...f, lugar: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Contacto</Label><Input value={f.contacto} onChange={(e) => setF({ ...f, contacto: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Observaciones</Label><Textarea rows={2} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={saveReschedule} disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!scheduling} onOpenChange={(o) => { if (!o) setScheduling(null); }}>
        <DialogContent>
          {(() => {
            const sup = scheduling ? suppliers[scheduling.supplier_id] : undefined;
            const nombre = sup ? `${sup.nombre} ${sup.apellido}`.trim() : "";
            const titulo = sup?.empresa || nombre || "proveedor";
            return (
              <>
                <DialogHeader><DialogTitle>Agendar cita con {titulo}</DialogTitle></DialogHeader>
                {sup && (
                  <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
                    <div className="font-medium text-foreground">Datos del proveedor</div>
                    <div><span className="text-muted-foreground">Empresa:</span> {sup.empresa || "—"}</div>
                    <div><span className="text-muted-foreground">Contacto:</span> {nombre || "—"}</div>
                    <div><span className="text-muted-foreground">Teléfono:</span> {sup.telefono ? <a href={`tel:${sup.telefono}`} className="hover:underline">{sup.telefono}</a> : "—"}</div>
                    <div><span className="text-muted-foreground">Correo:</span> {sup.email ? <a href={`mailto:${sup.email}`} className="hover:underline">{sup.email}</a> : "—"}</div>
                  </div>
                )}
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Fecha</Label><Input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div>
                    <div className="space-y-1.5"><Label>Hora</Label><Input type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></div>
                  </div>
                  <div className="space-y-1.5"><Label>Lugar</Label><Input value={f.lugar} onChange={(e) => setF({ ...f, lugar: e.target.value })} placeholder="Oficinas centrales, sala 3…" /></div>
                  <div className="space-y-1.5"><Label>Persona de contacto</Label><Input value={f.contacto} onChange={(e) => setF({ ...f, contacto: e.target.value })} placeholder={nombre || undefined} /></div>
                  <div className="space-y-1.5"><Label>Observaciones</Label><Textarea rows={2} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setScheduling(null)}>Cancelar</Button>
                  <Button onClick={saveSchedule} disabled={saving}>{saving ? "Guardando…" : "Agendar"}</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

