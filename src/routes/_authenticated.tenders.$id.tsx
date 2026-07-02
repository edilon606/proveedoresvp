import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Star, Award, X, FileText, Plus, Trash2, ListChecks } from "lucide-react";

export const Route = createFileRoute("/_authenticated/tenders/$id")({
  head: () => ({ meta: [{ title: "Detalle de licitación" }] }),
  component: TenderDetailPage,
});

interface Tender {
  id: string; material_id: string; category_id: string;
  cantidad: number; unidad: string; fecha_limite: string;
  comentarios: string | null; estado: "abierta" | "cerrada" | "adjudicada";
  awarded_quote_id: string | null; created_at: string;
}
interface Quote {
  id: string; tender_id: string; supplier_id: string;
  precio_unitario: number; precio_total: number; tiempo_entrega_dias: number;
  vigencia_dias: number | null;
  comentarios: string | null; archivo_url: string | null;
  cumple_requisitos: boolean;
  recomendado: boolean; created_at: string;
}
interface SupplierLite { id: string; nombre: string; apellido: string; empresa: string | null; }
interface HistoryRow { id: string; evento: string; created_at: string; payload: Record<string, unknown> | null; }
interface Requirement { id: string; tender_id: string; requisito: string; orden: number; }

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

function TenderDetailPage() {
  const { id } = useParams({ from: "/_authenticated/tenders/$id" });
  const { profile } = useAuth();
  const { isAdmin, isCompras, isProveedor, canSubmitQuotes, estado } = usePermissions();
  const canManage = isAdmin || isCompras;

  const [tender, setTender] = useState<Tender | null>(null);
  const [materialName, setMaterialName] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [suppliers, setSuppliers] = useState<Record<string, SupplierLite>>({});
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [myQuote, setMyQuote] = useState<Quote | null>(null);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [newReq, setNewReq] = useState("");
  const [savingReq, setSavingReq] = useState(false);

  // supplier form
  const [precioUnit, setPrecioUnit] = useState("");
  const [precioTotal, setPrecioTotal] = useState("");
  const [tiempo, setTiempo] = useState("");
  const [vigencia, setVigencia] = useState("");
  const [coment, setComent] = useState("");
  const [cumple, setCumple] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const tR = await supabase.from("tenders").select("*").eq("id", id).maybeSingle();
    if (tR.error) { toast.error(tR.error.message); return; }
    const t = tR.data as Tender | null;
    setTender(t);
    if (!t) return;

    const [mR, cR, qR, rR] = await Promise.all([
      supabase.from("materials").select("nombre").eq("id", t.material_id).maybeSingle(),
      supabase.from("supplier_categories").select("nombre").eq("id", t.category_id).maybeSingle(),
      supabase.from("tender_quotes").select("*").eq("tender_id", id).order("precio_total", { ascending: true }),
      supabase.from("tender_requirements").select("*").eq("tender_id", id).order("orden", { ascending: true }).order("created_at", { ascending: true }),
    ]);
    setMaterialName(((mR.data as { nombre: string } | null)?.nombre) ?? "—");
    setCategoryName(((cR.data as { nombre: string } | null)?.nombre) ?? "—");
    setRequirements((rR.data as Requirement[]) ?? []);
    const qs = (qR.data as Quote[]) ?? [];
    setQuotes(qs);

    const supplierIds = Array.from(new Set(qs.map((q) => q.supplier_id)));
    if (supplierIds.length > 0) {
      const { data: sup } = await supabase.from("profiles").select("id,nombre,apellido,empresa").in("id", supplierIds);
      const map: Record<string, SupplierLite> = {};
      ((sup as SupplierLite[]) ?? []).forEach((s) => { map[s.id] = s; });
      setSuppliers(map);
    } else { setSuppliers({}); }

    if (profile && isProveedor) {
      setMyQuote(qs.find((q) => q.supplier_id === profile.id) ?? null);
    }
    if (canManage) {
      const { data: hist } = await supabase.from("tender_history").select("id,evento,created_at,payload").eq("tender_id", id).order("created_at", { ascending: false });
      setHistory((hist as HistoryRow[]) ?? []);
    }
  }, [id, profile, isProveedor, canManage]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (myQuote) {
      setPrecioUnit(String(myQuote.precio_unitario));
      setPrecioTotal(String(myQuote.precio_total));
      setTiempo(String(myQuote.tiempo_entrega_dias));
      setVigencia(myQuote.vigencia_dias != null ? String(myQuote.vigencia_dias) : "");
      setComent(myQuote.comentarios ?? "");
      setCumple(!!myQuote.cumple_requisitos);
    }
  }, [myQuote]);

  const addRequirement = async () => {
    if (!tender) return;
    const txt = newReq.trim();
    if (!txt) { toast.error("Escribe el requisito"); return; }
    setSavingReq(true);
    const orden = (requirements[requirements.length - 1]?.orden ?? 0) + 1;
    const { error } = await supabase.from("tender_requirements").insert({ tender_id: tender.id, requisito: txt, orden });
    setSavingReq(false);
    if (error) { toast.error(error.message); return; }
    setNewReq("");
    await load();
  };

  const updateRequirement = async (r: Requirement, value: string) => {
    const { error } = await supabase.from("tender_requirements").update({ requisito: value }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    await load();
  };

  const deleteRequirement = async (r: Requirement) => {
    if (!confirm("¿Eliminar este requisito?")) return;
    const { error } = await supabase.from("tender_requirements").delete().eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    await load();
  };

  const submitQuote = async () => {
    if (!profile || !tender) return;
    if (!cumple) { toast.error("Debes confirmar que cumples todos los requisitos"); return; }
    try {
      const v = z.object({
        precioUnit: z.coerce.number().positive("Precio unitario debe ser > 0"),
        precioTotal: z.coerce.number().positive("Precio total debe ser > 0"),
        tiempo: z.coerce.number().int().nonnegative("Tiempo de entrega inválido"),
        vigencia: z.coerce.number().int().positive("Vigencia (días) debe ser > 0"),
      }).parse({ precioUnit, precioTotal, tiempo, vigencia });
      setSaving(true);

      let archivo_url: string | null = myQuote?.archivo_url ?? null;
      if (file) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
        if (ext !== "pdf") throw new Error("Sólo se permite PDF");
        const path = `${profile.id}/${tender.id}-${Date.now()}.${ext}`;
        const up = await supabase.storage.from("cotizaciones").upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        archivo_url = path;
      }

      const payload = {
        tender_id: tender.id, supplier_id: profile.id,
        precio_unitario: v.precioUnit, precio_total: v.precioTotal,
        tiempo_entrega_dias: v.tiempo,
        vigencia_dias: v.vigencia,
        comentarios: coment.trim() || null,
        cumple_requisitos: true,
        archivo_url,
      };
      const { error } = myQuote
        ? await supabase.from("tender_quotes").update(payload).eq("id", myQuote.id)
        : await supabase.from("tender_quotes").insert(payload);
      if (error) throw error;
      await supabase.from("tender_history").insert({
        tender_id: tender.id, evento: myQuote ? "cotizacion_actualizada" : "cotizacion_enviada", actor_id: profile.id,
        payload: { precio_total: v.precioTotal },
      });
      toast.success(myQuote ? "Cotización actualizada correctamente" : "Cotización enviada correctamente.");
      setFile(null);
      await load();
    } catch (err) {
      toast.error(err instanceof z.ZodError ? err.errors[0].message : err instanceof Error ? err.message : "Error");
    } finally { setSaving(false); }
  };

  const toggleRecommended = async (q: Quote) => {
    const { error } = await supabase.rpc("mark_quote_recommended", { _quote_id: q.id, _recomendado: !q.recomendado });
    if (error) { toast.error(error.message); return; }
    toast.success(!q.recomendado ? "Marcada como recomendada" : "Recomendación retirada");
    await load();
  };

  const awardTo = async (q: Quote) => {
    if (!tender) return;
    if (!confirm(`¿Adjudicar a ${supplierLabel(q.supplier_id)}?`)) return;
    const { error } = await supabase.rpc("award_tender", { _tender_id: tender.id, _quote_id: q.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Licitación adjudicada");
    await load();
  };

  const closeTender = async () => {
    if (!tender) return;
    if (!confirm("¿Cerrar la licitación sin adjudicar?")) return;
    const { error } = await supabase.rpc("close_tender", { _tender_id: tender.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Licitación cerrada");
    await load();
  };

  const openArchivo = async (path: string) => {
    const { data, error } = await supabase.storage.from("cotizaciones").createSignedUrl(path, 60);
    if (error || !data) { toast.error(error?.message ?? "No se pudo abrir"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const supplierLabel = (sid: string) => {
    const s = suppliers[sid];
    return s ? (s.empresa || `${s.nombre} ${s.apellido}`) : "—";
  };

  if (!tender) {
    return <div className="text-muted-foreground">Cargando…</div>;
  }

  const badgeFor = (e: Tender["estado"]) => {
    const cls = e === "abierta" ? "bg-success/15 text-success border-success/40"
      : e === "adjudicada" ? "bg-primary/15 text-primary border-primary/40"
      : "bg-muted text-muted-foreground";
    return <Badge variant="outline" className={cls}>{e}</Badge>;
  };

  const isOpen = tender.estado === "abierta";

  return (
    <div className="space-y-6">
      <Link to="/tenders"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1.5" /> Volver</Button></Link>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div>
            <CardTitle className="text-2xl">{materialName}</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">Categoría: {categoryName}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            {badgeFor(tender.estado)}
            {canManage && isOpen && <Button size="sm" variant="outline" onClick={closeTender}><X className="h-4 w-4 mr-1.5" /> Cerrar</Button>}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div><span className="text-muted-foreground">Cantidad: </span><span className="font-medium">{Number(tender.cantidad)} {tender.unidad}</span></div>
            <div><span className="text-muted-foreground">Fecha límite: </span><span className="font-medium">{tender.fecha_limite}</span></div>
            <div className="col-span-2 sm:col-span-2"><span className="text-muted-foreground">Comentarios: </span>{tender.comentarios ?? "—"}</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><ListChecks className="h-5 w-5" /> Requisitos ({requirements.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {requirements.length === 0 && (
            <p className="text-sm text-muted-foreground">{canManage ? "Aún no hay requisitos. Agrega los que necesites." : "Sin requisitos específicos."}</p>
          )}
          <ul className="space-y-2">
            {requirements.map((r) => (
              <li key={r.id} className="flex items-start gap-2">
                {canManage ? (
                  <>
                    <Input defaultValue={r.requisito} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.requisito) updateRequirement(r, v); }} />
                    <Button variant="ghost" size="icon" onClick={() => deleteRequirement(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </>
                ) : (
                  <div className="flex items-start gap-2 text-sm"><span className="text-muted-foreground mt-0.5">•</span><span>{r.requisito}</span></div>
                )}
              </li>
            ))}
          </ul>
          {canManage && (
            <div className="flex gap-2 pt-2">
              <Input placeholder="Ej. Espesor 23 micras" value={newReq} onChange={(e) => setNewReq(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addRequirement(); } }} />
              <Button onClick={addRequirement} disabled={savingReq}><Plus className="h-4 w-4 mr-1.5" /> Agregar</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isProveedor && (
        <Card>
          <CardHeader>
            <CardTitle>{myQuote ? "Tu cotización" : "Enviar cotización"}</CardTitle>
            {estado === "licitante" && (
              <p className="text-xs text-muted-foreground">Cuenta: Licitante. Puedes enviar y editar tu cotización mientras la licitación siga abierta.</p>
            )}
            {estado === "aprobado" && (
              <p className="text-xs text-muted-foreground">Cuenta: Proveedor Aprobado.</p>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {!canSubmitQuotes && (
              <p className="text-sm text-destructive">Tu cuenta está inactiva y no puede enviar cotizaciones.</p>
            )}
            {canSubmitQuotes && !isOpen && <p className="text-sm text-muted-foreground">La licitación ya no está abierta.</p>}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Precio unitario</Label><Input type="number" step="0.0001" min="0" value={precioUnit} onChange={(e) => setPrecioUnit(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Precio total</Label><Input type="number" step="0.01" min="0" value={precioTotal} onChange={(e) => setPrecioTotal(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Tiempo de entrega (días)</Label><Input type="number" min="0" value={tiempo} onChange={(e) => setTiempo(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Vigencia de la cotización (días)</Label><Input type="number" min="1" value={vigencia} onChange={(e) => setVigencia(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
            </div>
            <div className="space-y-1.5"><Label>Comentarios</Label><Textarea rows={2} value={coment} onChange={(e) => setComent(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
            <div className="space-y-1.5">
              <Label>Archivo PDF (opcional)</Label>
              <Input type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={!isOpen || !canSubmitQuotes} />
              {myQuote?.archivo_url && !file && (
                <button type="button" onClick={() => openArchivo(myQuote.archivo_url!)} className="text-xs text-primary underline">Ver archivo actual</button>
              )}
            </div>
            {isOpen && canSubmitQuotes && (
              <div className="flex items-start gap-2 pt-2 border-t">
                <Checkbox id="cumple" checked={cumple} onCheckedChange={(v) => setCumple(!!v)} />
                <Label htmlFor="cumple" className="text-sm leading-snug cursor-pointer">
                  Confirmo que mi producto cumple con todos los requisitos solicitados.
                </Label>
              </div>
            )}
            {isOpen && canSubmitQuotes && (
              <Button onClick={submitQuote} disabled={saving || !cumple}>{saving ? "Enviando…" : myQuote ? "Actualizar cotización" : "Enviar Cotización"}</Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Comparador de ofertas ({quotes.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Precio unitario</TableHead>
                  <TableHead>Precio total</TableHead>
                  <TableHead>Entrega</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>PDF</TableHead>
                  {canManage && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.length === 0 && <TableRow><TableCell colSpan={canManage ? 7 : 6} className="text-center py-6 text-muted-foreground">Sin cotizaciones aún</TableCell></TableRow>}
                {quotes.map((q) => {
                  const winner = tender.awarded_quote_id === q.id;
                  return (
                    <TableRow key={q.id} className={winner ? "bg-primary/5" : undefined}>
                      <TableCell className="font-medium flex items-center gap-2">
                        {canManage ? supplierLabel(q.supplier_id) : (q.supplier_id === profile?.id ? "Tu cotización" : "—")}
                        {q.recomendado && <Badge variant="outline" className="bg-warning/15 text-warning border-warning/40"><Star className="h-3 w-3 mr-1" /> Recomendado</Badge>}
                        {winner && <Badge variant="outline" className="bg-primary/15 text-primary border-primary/40"><Award className="h-3 w-3 mr-1" /> Ganador</Badge>}
                      </TableCell>
                      <TableCell>{money(q.precio_unitario)}</TableCell>
                      <TableCell className="font-medium">{money(q.precio_total)}</TableCell>
                      <TableCell>{q.tiempo_entrega_dias} días</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(q.created_at).toLocaleDateString("es-MX")}</TableCell>
                      <TableCell>
                        {q.archivo_url && (canManage || q.supplier_id === profile?.id) && (
                          <Button size="icon" variant="ghost" onClick={() => openArchivo(q.archivo_url!)}><FileText className="h-4 w-4" /></Button>
                        )}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => toggleRecommended(q)}>
                              <Star className={`h-4 w-4 ${q.recomendado ? "fill-warning text-warning" : ""}`} />
                            </Button>
                            {isAdmin && isOpen && (
                              <Button size="sm" onClick={() => awardTo(q)}><Award className="h-4 w-4 mr-1" /> Adjudicar</Button>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {canManage && history.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Historial</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Evento</TableHead><TableHead>Fecha</TableHead><TableHead>Detalle</TableHead></TableRow></TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>{h.evento}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString("es-MX")}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{h.payload ? JSON.stringify(h.payload) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
