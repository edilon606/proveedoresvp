import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Star, Search, History as HistoryIcon, Pencil, Mail, Phone, Building2, MessageSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/evaluations")({
  head: () => ({
    meta: [
      { title: "Evaluaciones de calidad — Pedidos" },
      { name: "description", content: "Evaluaciones de calidad de proveedores, apelaciones y auditoría de calificaciones." },
      { property: "og:title", content: "Evaluaciones de calidad — Pedidos" },
      { property: "og:description", content: "Consulta calificaciones, apelaciones de proveedores y el historial de cambios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EvaluationsPage,
});

interface Evaluation {
  id: string;
  purchase_id: string;
  created_at: string;
  updated_at: string;
  calificacion: number;
  calificacion_original: number;
  comentario: string;
  material_nombre: string;
  fecha_compra: string;
  precio_total: number;
  supplier_id: string;
  supplier_empresa: string | null;
  supplier_contacto: string | null;
  supplier_telefono: string | null;
  supplier_email: string | null;
  supplier_rfc: string | null;
  supplier_estado: string | null;
  buyer_id: string;
  buyer_nombre: string | null;
  buyer_email: string | null;
  reply_id: string | null;
  reply_mensaje: string | null;
  reply_created_at: string | null;
  num_cambios: number;
}
interface Change {
  id: string; calificacion_anterior: number; calificacion_nueva: number;
  motivo: string; admin_id: string; admin_nombre: string | null; created_at: string;
}
interface Score { supplier_id: string; promedio: number; total: number; }

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-4 w-4 ${i <= value ? "fill-warning text-warning" : "text-muted-foreground/40"}`} />
      ))}
      <span className="ml-1 text-xs text-muted-foreground">{value}/5</span>
    </span>
  );
}

function EvaluationsPage() {
  const { isAdmin, isCompras } = usePermissions();
  const canView = isAdmin || isCompras;

  const [rows, setRows] = useState<Evaluation[] | null>(null);
  const [scores, setScores] = useState<Score[]>([]);
  const [q, setQ] = useState("");

  const [historyOf, setHistoryOf] = useState<Evaluation | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);

  const [editOf, setEditOf] = useState<Evaluation | null>(null);
  const [newRating, setNewRating] = useState(0);
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [eR, sR] = await Promise.all([
      supabase.rpc("list_evaluations"),
      supabase.rpc("supplier_scores"),
    ]);
    if (eR.error) toast.error(eR.error.message);
    setRows((eR.data as Evaluation[]) ?? []);
    setScores((sR.data as Score[]) ?? []);
  }, []);

  useEffect(() => { if (canView) load(); }, [canView, load]);

  const filtered = useMemo(() => {
    if (!rows) return null;
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) =>
      (r.supplier_empresa ?? "").toLowerCase().includes(needle) ||
      (r.material_nombre ?? "").toLowerCase().includes(needle) ||
      (r.comentario ?? "").toLowerCase().includes(needle)
    );
  }, [rows, q]);

  if (!canView) return <Navigate to="/dashboard" />;

  const openHistory = async (e: Evaluation) => {
    setHistoryOf(e);
    setChanges([]);
    const { data, error } = await supabase.rpc("evaluation_history", { _evaluation_id: e.id });
    if (error) toast.error(error.message);
    else setChanges((data as Change[]) ?? []);
  };

  const openEdit = (e: Evaluation) => {
    setEditOf(e);
    setNewRating(e.calificacion);
    setMotivo("");
  };

  const saveRating = async () => {
    if (!editOf) return;
    if (!motivo.trim()) { toast.error("Debes capturar el motivo del cambio"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("admin_update_evaluation_rating", {
      _evaluation_id: editOf.id,
      _calificacion: newRating,
      _motivo: motivo.trim(),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Calificación actualizada — el cambio quedó registrado en el historial");
    setEditOf(null);
    await load();
  };

  const scoreOf = (supplierId: string) => scores.find((s) => s.supplier_id === supplierId);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Evaluaciones de calidad</h1>
          <p className="text-muted-foreground">Calificaciones de proveedores, apelaciones y auditoría de cambios</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar proveedor, producto…" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {scores.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Score histórico por proveedor</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {scores.map((s) => {
              const ev = rows?.find((r) => r.supplier_id === s.supplier_id);
              return (
                <div key={s.supplier_id} className="rounded-md border p-3">
                  <div className="font-medium text-sm truncate">{ev?.supplier_empresa ?? "Proveedor"}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <Stars value={Math.round(Number(s.promedio))} />
                    <span className="text-xs text-muted-foreground">({Number(s.promedio).toFixed(2)} · {s.total} evaluaciones)</span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {filtered === null && <p className="text-muted-foreground">Cargando…</p>}
        {filtered?.length === 0 && <p className="text-muted-foreground">Aún no hay evaluaciones registradas.</p>}
        {filtered?.map((e) => {
          const sc = scoreOf(e.supplier_id);
          return (
            <Card key={e.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <CardTitle className="text-lg">{e.material_nombre}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Pedido del {e.fecha_compra} · Evaluado el {new Date(e.created_at).toLocaleString("es-MX")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Stars value={e.calificacion} />
                    {e.calificacion !== e.calificacion_original && (
                      <Badge variant="outline" className="bg-warning/15 text-warning border-warning/40">Modificada</Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="rounded-md border p-3 bg-muted/30 grid sm:grid-cols-2 gap-1.5 text-xs">
                  <div className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-muted-foreground" /><span className="font-medium">{e.supplier_empresa ?? "—"}</span></div>
                  <div><span className="text-muted-foreground">Contacto: </span><span className="font-medium">{e.supplier_contacto ?? "—"}</span></div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    {e.supplier_telefono ? <a className="underline" href={`tel:${e.supplier_telefono}`}>{e.supplier_telefono}</a> : "—"}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    {e.supplier_email ? <a className="underline" href={`mailto:${e.supplier_email}`}>{e.supplier_email}</a> : "—"}
                  </div>
                  <div><span className="text-muted-foreground">RFC: </span>{e.supplier_rfc ?? "—"}</div>
                  <div><span className="text-muted-foreground">Score histórico: </span>{sc ? `${Number(sc.promedio).toFixed(2)} / 5 (${sc.total})` : "—"}</div>
                </div>

                <div>
                  <div className="text-xs text-muted-foreground mb-1">Comentario del comprador ({e.buyer_nombre ?? e.buyer_email ?? "—"})</div>
                  <p className="rounded-md border p-3 whitespace-pre-wrap">{e.comentario}</p>
                </div>

                {e.reply_id ? (
                  <div>
                    <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5" /> Respuesta del proveedor · {new Date(e.reply_created_at!).toLocaleString("es-MX")}
                    </div>
                    <p className="rounded-md border p-3 bg-primary/5 whitespace-pre-wrap">{e.reply_mensaje}</p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">El proveedor aún no ha respondido.</p>
                )}

                <div className="flex gap-2 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => openHistory(e)}>
                    <HistoryIcon className="h-4 w-4 mr-1.5" /> Historial ({e.num_cambios})
                  </Button>
                  {isAdmin && (
                    <Button size="sm" onClick={() => openEdit(e)}>
                      <Pencil className="h-4 w-4 mr-1.5" /> Modificar calificación
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!historyOf} onOpenChange={(o) => { if (!o) setHistoryOf(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Historial de la evaluación</DialogTitle></DialogHeader>
          {historyOf && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><b>{historyOf.material_nombre}</b></div>
                <div><span className="text-muted-foreground">Proveedor: </span><b>{historyOf.supplier_empresa ?? "—"}</b></div>
                <div><span className="text-muted-foreground">Calificación original: </span><b>{historyOf.calificacion_original}/5</b></div>
                <div><span className="text-muted-foreground">Calificación vigente: </span><b>{historyOf.calificacion}/5</b></div>
                <div><span className="text-muted-foreground">Comentario original: </span>{historyOf.comentario}</div>
                {historyOf.reply_mensaje && (
                  <div><span className="text-muted-foreground">Respuesta del proveedor: </span>{historyOf.reply_mensaje}</div>
                )}
              </div>
              <div>
                <div className="font-medium mb-2">Modificaciones ({changes.length})</div>
                {changes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No se ha modificado esta calificación.</p>
                ) : (
                  <div className="space-y-2">
                    {changes.map((c, i) => (
                      <div key={c.id} className="rounded-md border p-2 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Cambio #{i + 1}</span>
                          <span className="text-muted-foreground">{new Date(c.created_at).toLocaleString("es-MX")}</span>
                        </div>
                        <div>De <b>{c.calificacion_anterior}/5</b> a <b>{c.calificacion_nueva}/5</b></div>
                        <div><span className="text-muted-foreground">Motivo: </span>{c.motivo}</div>
                        <div><span className="text-muted-foreground">Administrador: </span>{c.admin_nombre ?? "—"}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter><Button onClick={() => setHistoryOf(null)}>Cerrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editOf} onOpenChange={(o) => { if (!o && !busy) setEditOf(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Modificar calificación</DialogTitle></DialogHeader>
          {editOf && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><b>{editOf.material_nombre}</b></div>
                <div><span className="text-muted-foreground">Proveedor: </span><b>{editOf.supplier_empresa ?? "—"}</b></div>
                <div><span className="text-muted-foreground">Calificación actual: </span><b>{editOf.calificacion}/5</b></div>
              </div>
              <div className="space-y-1.5">
                <Label>Nueva calificación *</Label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button key={i} type="button" onClick={() => setNewRating(i)} aria-label={`${i} estrellas`}>
                      <Star className={`h-7 w-7 ${i <= newRating ? "fill-warning text-warning" : "text-muted-foreground/40"}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Motivo del cambio *</Label>
                <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej. Se comprobó que la apelación era válida" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOf(null)} disabled={busy}>Cancelar</Button>
            <Button onClick={saveRating} disabled={busy || !motivo.trim() || newRating < 1}>{busy ? "Guardando…" : "Guardar cambio"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
