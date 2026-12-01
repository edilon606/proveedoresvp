import { pageHead } from "@/lib/page-head";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Star, Award, X, FileText, Image as ImageIcon, Plus, Trash2, ListChecks, Save, Mail, Phone, Building2, User as UserIcon, Calendar, Maximize2, MessageSquare, AlertTriangle } from "lucide-react";
import { SampleProcess, SamplePhoto, type SampleRow } from "@/components/samples/SampleProcess";
import { sampleReadyForAward, type SampleState } from "@/lib/sample-rules";
import { REQ_TYPE_LABEL, type RequirementType } from "@/lib/tender-requirements";

export const Route = createFileRoute("/_authenticated/tenders/$id")({
  head: () => pageHead("Detalle de licitación — Compras", "Propuestas, muestras físicas y seguimiento de la licitación."),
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
  foto_url: string | null;
  cumple_requisitos: boolean;
  recomendado: boolean; created_at: string;
  comentarios_recomendacion: string | null;
  aprobacion_estado: "pendiente" | "aprobada" | "rechazada" | null;
  motivo_rechazo: string | null;
}
interface SupplierLite { id: string; nombre: string; apellido: string; empresa: string | null; email: string | null; telefono: string | null; estado: string | null; }
interface HistoryRow { id: string; evento: string; created_at: string; payload: Record<string, unknown> | null; actor_nombre: string | null; }
interface Requirement {
  id: string; tender_id: string; orden: number;
  nombre: string | null; requisito: string | null;
  tipo: RequirementType;
  valor_esperado: string | null;
  opciones: string[] | null;
  obligatorio: boolean;
}
interface QuoteResponse {
  id: string; quote_id: string; requirement_id: string;
  valor_texto: string | null; valor_numero: number | null;
  valor_bool: boolean | null; valor_fecha: string | null;
  archivo_url: string | null;
}

type RespValue = { texto?: string; numero?: string; bool?: boolean; fecha?: string; archivo_url?: string | null; file?: File | null };

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

const reqLabel = (r: Requirement) => r.nombre || r.requisito || "Requisito";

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
  const [responses, setResponses] = useState<Record<string, RespValue>>({}); // by requirement_id
  const [sampleByQuote, setSampleByQuote] = useState<Record<string, SampleState>>({});

  // new-req form (admin)
  const [newReq, setNewReq] = useState<{ nombre: string; tipo: RequirementType; valor_esperado: string; obligatorio: boolean; opcionesText: string }>({ nombre: "", tipo: "texto", valor_esperado: "", obligatorio: true, opcionesText: "" });
  const [savingReq, setSavingReq] = useState(false);

  // supplier form
  const [precioUnit, setPrecioUnit] = useState("");
  const [precioTotal, setPrecioTotal] = useState("");
  const [tiempo, setTiempo] = useState("");
  const [vigencia, setVigencia] = useState("");
  const [coment, setComent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [cumplimientos, setCumplimientos] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    const tR = await supabase.from("tenders").select("*").eq("id", id).maybeSingle();
    if (tR.error) { toast.error(tR.error.message); return; }
    const t = tR.data as Tender | null;
    setTender(t);
    if (!t) { setNotFound(true); return; }
    setNotFound(false);


    const [mR, cR, qR, rR] = await Promise.all([
      supabase.from("materials").select("nombre").eq("id", t.material_id).maybeSingle(),
      supabase.from("supplier_categories").select("nombre").eq("id", t.category_id).maybeSingle(),
      supabase.from("tender_quotes").select("*").eq("tender_id", id).order("precio_unitario", { ascending: true }),
      supabase.from("tender_requirements").select("*").eq("tender_id", id).order("orden", { ascending: true }).order("created_at", { ascending: true }),
    ]);
    setMaterialName(((mR.data as { nombre: string } | null)?.nombre) ?? "—");
    setCategoryName(((cR.data as { nombre: string } | null)?.nombre) ?? "—");
    const reqs = (rR.data as Requirement[]) ?? [];
    setRequirements(reqs);
    const qs = (qR.data as Quote[]) ?? [];
    setQuotes(qs);

    const supplierIds = Array.from(new Set(qs.map((q) => q.supplier_id)));
    if (supplierIds.length > 0) {
      let map: Record<string, SupplierLite> = {};
      if (canManage) {
        // Admin/Compras: use list_suppliers RPC which returns full contact info regardless of RLS on profiles
        const { data: sup } = await supabase.rpc("list_suppliers");
        ((sup as SupplierLite[]) ?? []).forEach((s) => {
          if (supplierIds.includes(s.id)) map[s.id] = s;
        });
      } else {
        const { data: sup } = await supabase.from("profiles").select("id,nombre,apellido,empresa,email,telefono,estado").in("id", supplierIds);
        ((sup as SupplierLite[]) ?? []).forEach((s) => { map[s.id] = s; });
      }
      setSuppliers(map);
    } else { setSuppliers({}); }

    let mine: Quote | null = null;
    if (profile && isProveedor) {
      mine = qs.find((q) => q.supplier_id === profile.id) ?? null;
      setMyQuote(mine);
    }

    // Load responses for supplier's own quote
    if (mine) {
      const { data: resp } = await supabase.from("tender_quote_responses").select("*").eq("quote_id", mine.id);
      const map: Record<string, RespValue> = {};
      ((resp as QuoteResponse[]) ?? []).forEach((r) => {
        map[r.requirement_id] = {
          texto: r.valor_texto ?? undefined,
          numero: r.valor_numero != null ? String(r.valor_numero) : undefined,
          bool: r.valor_bool ?? undefined,
          fecha: r.valor_fecha ?? undefined,
          archivo_url: r.archivo_url ?? null,
        };
      });
      // ensure every requirement has an entry
      for (const req of reqs) if (!map[req.id]) map[req.id] = {};
      setResponses(map);
    } else {
      const map: Record<string, RespValue> = {};
      for (const req of reqs) map[req.id] = {};
      setResponses(map);
    }

    const { data: hist, error: historyError } = await supabase.rpc("list_sample_tender_history", { _tender_id: id });
    if (historyError) toast.error(historyError.message);
    setHistory((hist as HistoryRow[]) ?? []);
  }, [id, profile, isProveedor, canManage]);

  const samplesChanged = useCallback((rows: SampleRow[]) => {
    const states: Record<string, SampleState> = {};
    for (const row of rows) states[row.quote_id] = row.estado as SampleState;
    setSampleByQuote(states);
    void load();
  }, [load]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (myQuote) {
      setPrecioUnit(String(myQuote.precio_unitario));
      setPrecioTotal(String(myQuote.precio_total));
      setTiempo(String(myQuote.tiempo_entrega_dias));
      setVigencia(myQuote.vigencia_dias != null ? String(myQuote.vigencia_dias) : "");
      setComent(myQuote.comentarios ?? "");
    }
  }, [myQuote]);

  useEffect(() => {
    // prefill cumplimientos: if already submitted, mark all as confirmed
    setCumplimientos((prev) => {
      const next: Record<string, boolean> = {};
      for (const r of requirements) next[r.id] = prev[r.id] ?? !!myQuote;
      return next;
    });
  }, [requirements, myQuote]);

  const setResp = (rid: string, patch: Partial<RespValue>) =>
    setResponses((p) => ({ ...p, [rid]: { ...(p[rid] ?? {}), ...patch } }));

  const addRequirement = async () => {
    if (!tender) return;
    const nombre = newReq.nombre.trim();
    if (!nombre) { toast.error("Escribe el nombre del requisito"); return; }
    let opciones: string[] | null = null;
    if (newReq.tipo === "lista") {
      opciones = newReq.opcionesText.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean);
      if (opciones.length === 0) { toast.error("Agrega al menos una opción para la lista"); return; }
    }
    setSavingReq(true);
    const orden = (requirements[requirements.length - 1]?.orden ?? 0) + 1;
    const { error } = await supabase.from("tender_requirements").insert({
      tender_id: tender.id, nombre, requisito: nombre,
      tipo: newReq.tipo, valor_esperado: newReq.valor_esperado.trim() || null,
      opciones, obligatorio: newReq.obligatorio, orden,
    });
    setSavingReq(false);
    if (error) { toast.error(error.message); return; }
    setNewReq({ nombre: "", tipo: "texto", valor_esperado: "", obligatorio: true, opcionesText: "" });
    await load();
  };

  const saveRequirement = async (r: Requirement, patch: Partial<Requirement> & { opcionesText?: string }) => {
    const opciones = patch.opcionesText !== undefined
      ? patch.opcionesText.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean)
      : (patch.opciones ?? r.opciones ?? null);
    const update = {
      nombre: patch.nombre ?? r.nombre ?? "",
      requisito: patch.nombre ?? r.nombre ?? r.requisito ?? "",
      tipo: patch.tipo ?? r.tipo,
      valor_esperado: (patch.valor_esperado ?? r.valor_esperado) || null,
      obligatorio: patch.obligatorio ?? r.obligatorio,
      opciones,
    };
    const { error } = await supabase.from("tender_requirements").update(update).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    await load();
  };

  const deleteRequirement = async (r: Requirement) => {
    if (!confirm("¿Eliminar este requisito?")) return;
    const { error } = await supabase.from("tender_requirements").delete().eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    await load();
  };

  const validateResponses = (): string[] => {
    const missing: string[] = [];
    for (const req of requirements) {
      if (!req.obligatorio) continue;
      const v = responses[req.id] ?? {};
      let ok = false;
      switch (req.tipo) {
        case "texto": ok = !!(v.texto && v.texto.trim()); break;
        case "numero": ok = v.numero !== undefined && v.numero !== "" && !Number.isNaN(Number(v.numero)); break;
        case "booleano": ok = v.bool !== undefined && v.bool !== null; break;
        case "lista": ok = !!(v.texto && v.texto.trim()); break;
        case "fecha": ok = !!(v.fecha && v.fecha.trim()); break;
        case "archivo": ok = !!v.file || !!v.archivo_url; break;
      }
      if (!ok) missing.push(reqLabel(req));
    }
    return missing;
  };

  const submitQuote = async () => {
    if (!profile || !tender) return;
    try {
      const v = z.object({
        precioUnit: z.coerce.number().positive("Precio unitario debe ser > 0"),
        precioTotal: z.coerce.number().positive("Precio total debe ser > 0"),
        tiempo: z.coerce.number().int().nonnegative("Tiempo de entrega inválido"),
        vigencia: z.coerce.number().int().positive("Vigencia (días) debe ser > 0"),
      }).parse({ precioUnit, precioTotal, tiempo, vigencia });

      const missing = validateResponses();
      if (missing.length > 0) {
        toast.error(`Faltan requisitos obligatorios: ${missing.join(", ")}`);
        return;
      }

      if (requirements.length > 0) {
        const unchecked = requirements.filter((r) => !cumplimientos[r.id]);
        if (unchecked.length > 0) {
          toast.error("Debes confirmar que cumples todos los requisitos.");
          return;
        }
      }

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

      let foto_url: string | null = myQuote?.foto_url ?? null;
      if (foto) {
        const ext = foto.name.split(".").pop()?.toLowerCase() ?? "";
        if (!["jpg", "jpeg", "png", "webp"].includes(ext)) throw new Error("Formatos permitidos: JPG, PNG, WEBP");
        const path = `${profile.id}/${tender.id}-foto-${Date.now()}.${ext}`;
        const up = await supabase.storage.from("cotizaciones").upload(path, foto, { contentType: foto.type, upsert: false });
        if (up.error) throw up.error;
        foto_url = path;
      }

      const payload = {
        tender_id: tender.id, supplier_id: profile.id,
        precio_unitario: v.precioUnit, precio_total: v.precioTotal,
        tiempo_entrega_dias: v.tiempo,
        vigencia_dias: v.vigencia,
        comentarios: coment.trim() || null,
        cumple_requisitos: true,
        archivo_url,
        foto_url,
      };
      let quoteId = myQuote?.id ?? null;
      if (myQuote) {
        const { error } = await supabase.from("tender_quotes").update(payload).eq("id", myQuote.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("tender_quotes").insert(payload).select("id").single();
        if (error) throw error;
        quoteId = (data as { id: string }).id;
      }

      // Upload any requirement file responses and persist responses
      if (quoteId) {
        const rows: Array<{
          quote_id: string; requirement_id: string;
          valor_texto: string | null; valor_numero: number | null;
          valor_bool: boolean | null; valor_fecha: string | null; archivo_url: string | null;
        }> = [];
        for (const req of requirements) {
          const rv = responses[req.id] ?? {};
          let ru = rv.archivo_url ?? null;
          if (req.tipo === "archivo" && rv.file) {
            const ext = rv.file.name.split(".").pop()?.toLowerCase() ?? "bin";
            const path = `${profile.id}/req-${req.id}-${Date.now()}.${ext}`;
            const up = await supabase.storage.from("cotizaciones").upload(path, rv.file, { contentType: rv.file.type, upsert: false });
            if (up.error) throw up.error;
            ru = path;
          }
          rows.push({
            quote_id: quoteId,
            requirement_id: req.id,
            valor_texto: req.tipo === "texto" || req.tipo === "lista" ? (rv.texto ?? null) : null,
            valor_numero: req.tipo === "numero" && rv.numero !== undefined && rv.numero !== "" ? Number(rv.numero) : null,
            valor_bool: req.tipo === "booleano" ? (rv.bool ?? null) : null,
            valor_fecha: req.tipo === "fecha" ? (rv.fecha ?? null) : null,
            archivo_url: req.tipo === "archivo" ? ru : null,
          });
        }
        if (rows.length > 0) {
          const { error: upErr } = await supabase.from("tender_quote_responses").upsert(rows, { onConflict: "quote_id,requirement_id" });
          if (upErr) throw upErr;
        }
      }

      await supabase.from("tender_history").insert({
        tender_id: tender.id, evento: myQuote ? "cotizacion_actualizada" : "cotizacion_enviada", actor_id: profile.id,
        payload: { precio_total: v.precioTotal },
      });
      toast.success(myQuote ? "Cotización actualizada correctamente" : "Cotización enviada correctamente.");
      setFile(null);
      setFoto(null);
      await load();
    } catch (err) {
      toast.error(err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error");
    } finally { setSaving(false); }
  };

  const toggleRecommended = async (q: Quote) => {
    if (q.recomendado && q.aprobacion_estado === "pendiente") {
      toast.info("Ya está enviada al Administrador para aprobación");
      return;
    }
    const comentarios = window.prompt("Comentarios para el Administrador (opcional):", q.comentarios_recomendacion ?? "") ?? undefined;
    if (comentarios === undefined) return;
    const { error } = await supabase.rpc("recommend_quote", { _quote_id: q.id, _comentarios: comentarios });
    if (error) { toast.error(error.message); return; }
    toast.success("Recomendación enviada al Administrador");
    await load();
  };

  // Justification dialog state (when awarded quote is not the cheapest)
  const [awardTarget, setAwardTarget] = useState<Quote | null>(null);
  const [awardMotivo, setAwardMotivo] = useState("");
  const [awardBusy, setAwardBusy] = useState(false);
  const [awardLowest, setAwardLowest] = useState<{ price: number; supplier: string } | null>(null);

  const doAward = async (q: Quote, justificacion: string | null) => {
    if (!tender) return { ok: false as const };
    setAwardBusy(true);
    const args: { _tender_id: string; _quote_id: string; _justificacion?: string } = {
      _tender_id: tender.id, _quote_id: q.id,
    };
    if (justificacion) args._justificacion = justificacion;
    const { error } = await supabase.rpc("award_tender", args);
    setAwardBusy(false);
    if (error) {
      if (error.message?.includes("JUSTIFICACION_REQUERIDA")) {
        return { ok: false as const, needJustification: true };
      }
      toast.error(error.message);
      return { ok: false as const };
    }
    toast.success("Licitación adjudicada correctamente.");
    await load();
    return { ok: true as const };
  };

  const [confirmTarget, setConfirmTarget] = useState<Quote | null>(null);

  const awardTo = async (q: Quote) => {
    if (!tender) return;
    // Compute lowest-priced quote locally to decide whether to ask for justification
    const cheapest = quotes.reduce<Quote | null>((min, cur) =>
      !min || cur.precio_total < min.precio_total ? cur : min, null);
    const isCheapest = !cheapest || cheapest.id === q.id || cheapest.precio_total >= q.precio_total;
    if (!isCheapest && cheapest) {
      setConfirmTarget(null);
      setAwardTarget(q);
      setAwardMotivo("");
      setAwardLowest({ price: cheapest.precio_total, supplier: supplierLabel(cheapest.supplier_id) });
      return;
    }
    const res = await doAward(q, null);
    if (res?.ok) setConfirmTarget(null);
  };

  const submitJustification = async () => {
    if (!awardTarget) return;
    const motivo = awardMotivo.trim();
    if (!motivo) { toast.error("Debes capturar el motivo de la decisión"); return; }
    const res = await doAward(awardTarget, motivo);
    if (res.ok) { setAwardTarget(null); setAwardMotivo(""); setAwardLowest(null); }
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

  if (notFound) return (
    <div className="space-y-4">
      <Link to="/tenders"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1.5" /> Volver</Button></Link>
      <Card><CardContent className="py-8 text-center text-muted-foreground">Esta licitación no existe o no tienes acceso a ella.</CardContent></Card>
    </div>
  );
  if (!tender) return <div className="text-muted-foreground">Cargando…</div>;


  const badgeFor = (e: Tender["estado"]) => {
    const cls = e === "abierta" ? "bg-success/15 text-success border-success/40"
      : e === "adjudicada" ? "bg-primary/15 text-primary border-primary/40"
      : "bg-muted text-muted-foreground";
    return <Badge variant="outline" className={cls}>{e}</Badge>;
  };

  const isOpen = tender.estado === "abierta";

  const renderReqInput = (req: Requirement) => {
    const v = responses[req.id] ?? {};
    const disabled = !isOpen || !canSubmitQuotes;
    switch (req.tipo) {
      case "texto":
        return <Input value={v.texto ?? ""} onChange={(e) => setResp(req.id, { texto: e.target.value })} disabled={disabled} />;
      case "numero":
        return <Input type="number" step="any" value={v.numero ?? ""} onChange={(e) => setResp(req.id, { numero: e.target.value })} disabled={disabled} placeholder={req.valor_esperado ?? ""} />;
      case "booleano":
        return (
          <div className="flex gap-4 items-center">
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input type="radio" name={`b-${req.id}`} checked={v.bool === true} onChange={() => setResp(req.id, { bool: true })} disabled={disabled} /> Sí
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input type="radio" name={`b-${req.id}`} checked={v.bool === false} onChange={() => setResp(req.id, { bool: false })} disabled={disabled} /> No
            </label>
          </div>
        );
      case "lista": {
        const opts = req.opciones ?? [];
        return (
          <Select value={v.texto ?? ""} onValueChange={(val) => setResp(req.id, { texto: val })} disabled={disabled}>
            <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
            <SelectContent>{opts.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
          </Select>
        );
      }
      case "fecha":
        return <Input type="date" value={v.fecha ?? ""} onChange={(e) => setResp(req.id, { fecha: e.target.value })} disabled={disabled} />;
      case "archivo":
        return (
          <div className="space-y-1">
            <Input type="file" onChange={(e) => setResp(req.id, { file: e.target.files?.[0] ?? null })} disabled={disabled} />
            {v.archivo_url && !v.file && (
              <button type="button" onClick={() => openArchivo(v.archivo_url!)} className="text-xs text-primary underline">Ver archivo actual</button>
            )}
          </div>
        );
    }
  };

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
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ListChecks className="h-5 w-5" /> Requisitos ({requirements.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {requirements.length === 0 && (
            <p className="text-sm text-muted-foreground">{canManage ? "Aún no hay requisitos. Agrega los que necesites." : "Sin requisitos específicos."}</p>
          )}

          {canManage ? (
            <div className="space-y-3">
              {requirements.map((r) => (
                <AdminReqRow key={r.id} req={r} onSave={saveRequirement} onDelete={deleteRequirement} />
              ))}

              <div className="border border-dashed rounded-md p-3 space-y-2 bg-muted/20">
                <div className="text-sm font-medium">Nuevo requisito</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <div className="space-y-1"><Label className="text-xs">Nombre</Label><Input value={newReq.nombre} onChange={(e) => setNewReq({ ...newReq, nombre: e.target.value })} placeholder="Ej. Espesor" /></div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select value={newReq.tipo} onValueChange={(v) => setNewReq({ ...newReq, tipo: v as RequirementType })}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>{(Object.keys(REQ_TYPE_LABEL) as RequirementType[]).map((t) => <SelectItem key={t} value={t}>{REQ_TYPE_LABEL[t]}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1"><Label className="text-xs">Valor esperado</Label><Input value={newReq.valor_esperado} onChange={(e) => setNewReq({ ...newReq, valor_esperado: e.target.value })} placeholder="ej. 23 micras" disabled={newReq.tipo === "archivo" || newReq.tipo === "booleano"} /></div>
                  <div className="flex items-end gap-2">
                    <Checkbox id="obl-new" checked={newReq.obligatorio} onCheckedChange={(v) => setNewReq({ ...newReq, obligatorio: !!v })} />
                    <Label htmlFor="obl-new" className="text-sm cursor-pointer">Obligatorio</Label>
                  </div>
                  {newReq.tipo === "lista" && (
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-xs">Opciones (una por línea o separadas por coma)</Label>
                      <Textarea rows={2} value={newReq.opcionesText} onChange={(e) => setNewReq({ ...newReq, opcionesText: e.target.value })} placeholder={"Transparente\nNegro"} />
                    </div>
                  )}
                </div>
                <Button onClick={addRequirement} disabled={savingReq} size="sm"><Plus className="h-4 w-4 mr-1.5" /> Agregar</Button>
              </div>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {requirements.map((r) => (
                <li key={r.id} className="flex items-start gap-2 text-sm">
                  <span className="text-muted-foreground mt-0.5">•</span>
                  <span>
                    <span className="font-medium">{reqLabel(r)}</span>
                    <span className="text-muted-foreground"> — {REQ_TYPE_LABEL[r.tipo]}</span>
                    {r.valor_esperado && <span className="text-muted-foreground"> · Esperado: {r.valor_esperado}</span>}
                    {r.tipo === "lista" && r.opciones && r.opciones.length > 0 && <span className="text-muted-foreground"> · Opciones: {r.opciones.join(", ")}</span>}
                    {r.obligatorio && <Badge variant="outline" className="ml-2 text-[10px]">Obligatorio</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {isProveedor && (
        <Card>
          <CardHeader>
            <CardTitle>{myQuote ? "Tu cotización" : "Enviar cotización"}</CardTitle>
            {estado === "licitante" && <p className="text-xs text-muted-foreground">Cuenta: Licitante. Puedes enviar y editar tu cotización mientras la licitación siga abierta.</p>}
            {estado === "aprobado" && <p className="text-xs text-muted-foreground">Cuenta: Proveedor Aprobado.</p>}
          </CardHeader>
          <CardContent className="space-y-3">
            {!canSubmitQuotes && <p className="text-sm text-destructive">Tu cuenta está inactiva y no puede enviar cotizaciones.</p>}
            {canSubmitQuotes && !isOpen && <p className="text-sm text-muted-foreground">La licitación ya no está abierta.</p>}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Precio unitario</Label><Input type="number" step="0.0001" min="0" value={precioUnit} onChange={(e) => setPrecioUnit(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Precio total</Label><Input type="number" step="0.01" min="0" value={precioTotal} onChange={(e) => setPrecioTotal(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Tiempo de entrega (días)</Label><Input type="number" min="0" value={tiempo} onChange={(e) => setTiempo(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
              <div className="space-y-1.5"><Label>Vigencia de la cotización (días)</Label><Input type="number" min="1" value={vigencia} onChange={(e) => setVigencia(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
            </div>
            <div className="space-y-1.5"><Label>Comentarios</Label><Textarea rows={2} value={coment} onChange={(e) => setComent(e.target.value)} disabled={!isOpen || !canSubmitQuotes} /></div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Fotografía del producto (JPG, PNG, WEBP)</Label>
                <Input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} disabled={!isOpen || !canSubmitQuotes} />
                {myQuote?.foto_url && !foto && (
                  <button type="button" onClick={() => openArchivo(myQuote.foto_url!)} className="text-xs text-primary underline">Ver fotografía actual</button>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Archivo PDF (ficha técnica, catálogo, certificados)</Label>
                <Input type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={!isOpen || !canSubmitQuotes} />
                {myQuote?.archivo_url && !file && (
                  <button type="button" onClick={() => openArchivo(myQuote.archivo_url!)} className="text-xs text-primary underline">Ver PDF actual</button>
                )}
              </div>
            </div>

            {requirements.length > 0 && (
              <div className="border-t pt-3 space-y-3">
                <div className="text-sm font-medium">Requisitos de la licitación</div>
                {requirements.map((req) => (
                  <div key={req.id} className="space-y-1.5 border rounded-md p-3 bg-muted/20">
                    <Label className="flex items-center gap-2">
                      <span className="font-medium">{reqLabel(req)}{req.obligatorio && <span className="text-destructive"> *</span>}</span>
                      <span className="text-xs text-muted-foreground">({REQ_TYPE_LABEL[req.tipo]}{req.valor_esperado ? ` · esperado: ${req.valor_esperado}` : ""})</span>
                    </Label>
                    {renderReqInput(req)}
                    <label className="flex items-center gap-2 pt-1 text-sm cursor-pointer">
                      <Checkbox
                        checked={!!cumplimientos[req.id]}
                        onCheckedChange={(v) => setCumplimientos((p) => ({ ...p, [req.id]: !!v }))}
                        disabled={!isOpen || !canSubmitQuotes}
                      />
                      <span>Cumplo con este requisito.</span>
                    </label>
                  </div>
                ))}
              </div>
            )}

            {isOpen && canSubmitQuotes && (
              <Button onClick={submitQuote} disabled={saving}>{saving ? "Enviando…" : myQuote ? "Actualizar cotización" : "Enviar Cotización"}</Button>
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
                  <TableHead>Vigencia</TableHead>
                  <TableHead>Comentarios</TableHead>
                  <TableHead>Foto</TableHead>
                  <TableHead>PDF</TableHead>
                  <TableHead>Fecha envío</TableHead>
                  {canManage && <TableHead className="text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.length === 0 && <TableRow><TableCell colSpan={canManage ? 11 : 10} className="text-center py-6 text-muted-foreground">Sin cotizaciones aún</TableCell></TableRow>}
                {quotes.map((q) => {
                  const winner = tender.awarded_quote_id === q.id;
                  const canSeeFiles = canManage || q.supplier_id === profile?.id;
                  return (
                    <TableRow key={q.id} className={winner ? "bg-primary/5" : undefined}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2 flex-wrap">
                          {canManage ? supplierLabel(q.supplier_id) : (q.supplier_id === profile?.id ? "Tu cotización" : "—")}
                          {q.recomendado && <Badge variant="outline" className="bg-warning/15 text-warning border-warning/40"><Star className="h-3 w-3 mr-1" /> Recomendado</Badge>}
                          {q.aprobacion_estado === "pendiente" && <Badge variant="outline">Pendiente aprobación</Badge>}
                          {q.aprobacion_estado === "aprobada" && <Badge variant="outline" className="bg-success/15 text-success border-success/40">Aprobado</Badge>}
                          {q.aprobacion_estado === "rechazada" && <Badge variant="outline" className="bg-destructive/15 text-destructive border-destructive/40" title={q.motivo_rechazo ?? ""}>Rechazado</Badge>}
                          {winner && <Badge variant="outline" className="bg-primary/15 text-primary border-primary/40"><Award className="h-3 w-3 mr-1" /> Ganador</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>{money(q.precio_unitario)}</TableCell>
                      <TableCell className="font-medium">{money(q.precio_total)}</TableCell>
                      <TableCell>{q.tiempo_entrega_dias} días</TableCell>
                      <TableCell>{q.vigencia_dias != null ? `${q.vigencia_dias} días` : "—"}</TableCell>
                      <TableCell className="max-w-[220px] text-xs text-muted-foreground truncate" title={q.comentarios ?? ""}>{q.comentarios ?? "—"}</TableCell>
                      <TableCell>
                        {q.foto_url && canSeeFiles ? (
                          <Button size="icon" variant="ghost" onClick={() => openArchivo(q.foto_url!)}><ImageIcon className="h-4 w-4" /></Button>
                        ) : <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell>
                        {q.archivo_url && canSeeFiles ? (
                          <Button size="icon" variant="ghost" onClick={() => openArchivo(q.archivo_url!)}><FileText className="h-4 w-4" /></Button>
                        ) : <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(q.created_at).toLocaleString("es-MX")}</TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => toggleRecommended(q)}>
                              <Star className={`h-4 w-4 ${q.recomendado ? "fill-warning text-warning" : ""}`} />
                            </Button>
                            {isOpen && sampleReadyForAward(sampleByQuote[q.id]) && (q.aprobacion_estado === "aprobada" || (isAdmin && q.recomendado && q.aprobacion_estado === "pendiente")) && (
                              <Button size="sm" onClick={() => setConfirmTarget(q)}><Award className="h-4 w-4 mr-1" /> Adjudicar Licitación</Button>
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

      {canManage && quotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Fichas detalladas de cotizaciones ({quotes.length})</CardTitle>
            <p className="text-sm text-muted-foreground">Información completa del proveedor, propuesta y evidencias.</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {quotes.map((q) => (
              <QuoteFicha key={q.id} q={q} supplier={suppliers[q.supplier_id]} />
            ))}
          </CardContent>
        </Card>
      )}



      <SampleProcess tenderId={tender.id} onChanged={samplesChanged} />

      {history.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Historial</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Evento</TableHead><TableHead>Fecha</TableHead><TableHead>Responsable</TableHead><TableHead>Detalle</TableHead></TableRow></TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>{({ recomendacion_enviada: "Recomendación de Compras", recomendacion_aprobada: "Aprobación de Administrador", muestra_pendiente_envio: "Muestra pendiente de envío", muestra_enviada: "Muestra enviada", muestra_recibida: "Muestra recibida por almacén" } as Record<string, string>)[h.evento] ?? h.evento}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString("es-MX")}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{h.actor_nombre || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {h.evento.startsWith("muestra_") ? <div className="space-y-2">
                        <span>{h.evento === "muestra_recibida" ? "Muestra recibida" : h.evento === "muestra_enviada" ? "Pendiente de recepción física" : "Pendiente de envío"}</span>
                        {typeof h.payload?.["foto_path"] === "string" && <SamplePhoto path={h.payload["foto_path"]} alt="Fotografía de la muestra en el historial" compact />}
                      </div> : h.payload ? JSON.stringify(h.payload) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <AwardConversation tenderId={tender.id} canManage={canManage} currentUserId={profile?.id ?? null} />

      <Dialog open={!!confirmTarget} onOpenChange={(o) => { if (!o) setConfirmTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Award className="h-5 w-5 text-primary" /> Confirmar adjudicación</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p>¿Estás seguro de que deseas adjudicar esta licitación a este proveedor?</p>
            {confirmTarget && (
              <div className="rounded-md border p-3 space-y-1.5">
                <div><span className="text-muted-foreground">Producto: </span><span className="font-medium">{materialName}</span></div>
                <div><span className="text-muted-foreground">Proveedor: </span><span className="font-medium">{supplierLabel(confirmTarget.supplier_id)}</span></div>
                <div><span className="text-muted-foreground">Precio unitario: </span><span className="font-medium">{money(confirmTarget.precio_unitario)}</span></div>
                <div><span className="text-muted-foreground">Cantidad: </span><span className="font-medium">{Number(tender.cantidad)} {tender.unidad}</span></div>
                <div><span className="text-muted-foreground">Total: </span><span className="font-medium">{money(confirmTarget.precio_total)}</span></div>
                <div><span className="text-muted-foreground">Tiempo de entrega: </span><span className="font-medium">{confirmTarget.tiempo_entrega_dias} días</span></div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmTarget(null)} disabled={awardBusy}>Cancelar</Button>
            <Button onClick={() => confirmTarget && awardTo(confirmTarget)} disabled={awardBusy}>
              <Award className="h-4 w-4 mr-1.5" /> {awardBusy ? "Adjudicando…" : "Confirmar adjudicación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!awardTarget} onOpenChange={(o) => { if (!o) { setAwardTarget(null); setAwardMotivo(""); setAwardLowest(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-warning" /> Justificación de selección</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Se detectó que existe una cotización con un precio menor. Es obligatorio justificar por qué se seleccionó otra propuesta.
            </p>
            {awardLowest && awardTarget && (
              <div className="rounded-md border p-3 bg-muted/30 space-y-1 text-xs">
                <div><span className="text-muted-foreground">Adjudicación propuesta:</span> <span className="font-medium">{supplierLabel(awardTarget.supplier_id)} — {money(awardTarget.precio_total)}</span></div>
                <div><span className="text-muted-foreground">Oferta más económica:</span> <span className="font-medium">{awardLowest.supplier} — {money(awardLowest.price)}</span></div>
                <div><span className="text-muted-foreground">Diferencia:</span> <span className="font-medium text-warning">{money(awardTarget.precio_total - awardLowest.price)}</span></div>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="motivo-award">Motivo de la decisión *</Label>
              <Textarea id="motivo-award" rows={5} value={awardMotivo} onChange={(e) => setAwardMotivo(e.target.value)}
                placeholder="Ej. Mejor calidad, mejor tiempo de entrega, mejor experiencia previa, cumplimiento comprobado, certificaciones, servicio postventa, etc." />
              <p className="text-xs text-muted-foreground">Esta justificación se guardará permanentemente y será visible para el licitante afectado.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setAwardTarget(null); setAwardMotivo(""); setAwardLowest(null); }} disabled={awardBusy}>Cancelar</Button>
            <Button onClick={submitJustification} disabled={awardBusy || !awardMotivo.trim()}>
              <Award className="h-4 w-4 mr-1.5" /> {awardBusy ? "Adjudicando…" : "Adjudicar con justificación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminReqRow({ req, onSave, onDelete }: {
  req: Requirement;
  onSave: (r: Requirement, patch: Partial<Requirement> & { opcionesText?: string }) => Promise<void>;
  onDelete: (r: Requirement) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(req.nombre ?? req.requisito ?? "");
  const [tipo, setTipo] = useState<RequirementType>(req.tipo);
  const [valorEsp, setValorEsp] = useState(req.valor_esperado ?? "");
  const [obligatorio, setObligatorio] = useState(req.obligatorio);
  const [opcionesText, setOpcionesText] = useState((req.opciones ?? []).join("\n"));
  const [saving, setSaving] = useState(false);

  const dirty =
    nombre !== (req.nombre ?? req.requisito ?? "") ||
    tipo !== req.tipo ||
    valorEsp !== (req.valor_esperado ?? "") ||
    obligatorio !== req.obligatorio ||
    opcionesText !== (req.opciones ?? []).join("\n");

  const save = async () => {
    setSaving(true);
    await onSave(req, { nombre: nombre.trim(), tipo, valor_esperado: valorEsp.trim(), obligatorio, opcionesText });
    setSaving(false);
  };

  return (
    <div className="border rounded-md p-3 space-y-2 bg-muted/20">
      <div className="grid sm:grid-cols-2 gap-2">
        <div className="space-y-1"><Label className="text-xs">Nombre</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
        <div className="space-y-1">
          <Label className="text-xs">Tipo</Label>
          <Select value={tipo} onValueChange={(v) => setTipo(v as RequirementType)}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(REQ_TYPE_LABEL) as RequirementType[]).map((t) => <SelectItem key={t} value={t}>{REQ_TYPE_LABEL[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label className="text-xs">Valor esperado</Label><Input value={valorEsp} onChange={(e) => setValorEsp(e.target.value)} disabled={tipo === "archivo" || tipo === "booleano"} /></div>
        <div className="flex items-end gap-2">
          <Checkbox id={`obl-${req.id}`} checked={obligatorio} onCheckedChange={(v) => setObligatorio(!!v)} />
          <Label htmlFor={`obl-${req.id}`} className="text-sm cursor-pointer">Obligatorio</Label>
        </div>
        {tipo === "lista" && (
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-xs">Opciones (una por línea)</Label>
            <Textarea rows={2} value={opcionesText} onChange={(e) => setOpcionesText(e.target.value)} />
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => onDelete(req)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
        <Button size="sm" onClick={save} disabled={!dirty || saving}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Guardando…" : "Guardar"}</Button>
      </div>
    </div>
  );
}

function QuoteFicha({ q, supplier }: { q: Quote; supplier: SupplierLite | undefined }) {
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    let cancel = false;
    (async () => {
      if (q.foto_url) {
        const { data } = await supabase.storage.from("cotizaciones").createSignedUrl(q.foto_url, 3600);
        if (!cancel) setFotoUrl(data?.signedUrl ?? null);
      }
      if (q.archivo_url) {
        const { data } = await supabase.storage.from("cotizaciones").createSignedUrl(q.archivo_url, 3600);
        if (!cancel) setPdfUrl(data?.signedUrl ?? null);
      }
    })();
    return () => { cancel = true; };
  }, [q.foto_url, q.archivo_url]);

  const empresa = supplier?.empresa ?? "—";
  const nombre = supplier?.nombre ?? "—";
  const apellido = supplier?.apellido ?? "";
  const email = supplier?.email ?? null;
  const tel = supplier?.telefono ?? null;
  const estado = supplier?.estado ?? null;
  const estadoLabel = estado === "aprobado" ? "Proveedor Aprobado" : estado === "licitante" ? "Licitante" : (estado ?? "—");
  const estadoCls = estado === "aprobado"
    ? "bg-success/15 text-success border-success/40"
    : estado === "licitante"
    ? "bg-warning/15 text-warning-foreground border-warning/40"
    : "";

  return (
    <div className="border rounded-lg p-4 space-y-4 bg-card">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            <span className="text-lg font-semibold">{empresa}</span>
            <Badge variant="outline" className={estadoCls}>{estadoLabel}</Badge>
          </div>
          <div className="text-sm text-muted-foreground flex items-center gap-1.5 mt-1">
            <UserIcon className="h-3.5 w-3.5" /> {nombre} {apellido}
          </div>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" /> Enviada: {new Date(q.created_at).toLocaleString("es-MX")}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
        <div><div className="text-xs text-muted-foreground">Precio unitario</div><div className="font-medium">{money(q.precio_unitario)}</div></div>
        <div><div className="text-xs text-muted-foreground">Precio total</div><div className="font-medium">{money(q.precio_total)}</div></div>
        <div><div className="text-xs text-muted-foreground">Tiempo de entrega</div><div className="font-medium">{q.tiempo_entrega_dias} días</div></div>
        <div><div className="text-xs text-muted-foreground">Vigencia</div><div className="font-medium">{q.vigencia_dias != null ? `${q.vigencia_dias} días` : "—"}</div></div>
      </div>

      <div>
        <div className="text-xs text-muted-foreground mb-1">Comentarios del proveedor</div>
        <div className="text-sm whitespace-pre-wrap border rounded-md p-3 bg-muted/20 min-h-[2.5rem]">
          {q.comentarios?.trim() ? q.comentarios : <span className="text-muted-foreground italic">Sin comentarios.</span>}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Fotografía</div>
          {q.foto_url ? (
            fotoUrl ? (
              <div className="relative group">
                <img src={fotoUrl} alt="Fotografía del producto" className="w-full max-h-64 object-contain rounded-md border bg-muted/20" />
                <Button size="sm" variant="secondary" className="absolute top-2 right-2 opacity-90" onClick={() => setZoom(true)}>
                  <Maximize2 className="h-3.5 w-3.5 mr-1" /> Ampliar
                </Button>
              </div>
            ) : <div className="text-xs text-muted-foreground">Cargando vista previa…</div>
          ) : (
            <div className="text-sm text-muted-foreground border border-dashed rounded-md p-4 text-center">El proveedor no adjuntó este documento.</div>
          )}
        </div>
        <div className="space-y-2">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Documento PDF</div>
          {q.archivo_url ? (
            <Button variant="outline" onClick={() => pdfUrl && window.open(pdfUrl, "_blank")} disabled={!pdfUrl}>
              <FileText className="h-4 w-4 mr-1.5" /> {pdfUrl ? "Ver PDF" : "Cargando…"}
            </Button>
          ) : (
            <div className="text-sm text-muted-foreground border border-dashed rounded-md p-4 text-center">El proveedor no adjuntó este documento.</div>
          )}
        </div>
      </div>

      <div className="border-t pt-3">
        <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-2">Datos de contacto</div>
        <div className="grid sm:grid-cols-2 gap-2 text-sm">
          <div className="flex items-center gap-2"><Building2 className="h-4 w-4 text-muted-foreground" /> <span>{empresa}</span></div>
          <div className="flex items-center gap-2"><UserIcon className="h-4 w-4 text-muted-foreground" /> <span>{nombre} {apellido}</span></div>
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-muted-foreground" />
            {tel ? <a href={`tel:${tel}`} className="text-primary hover:underline">{tel}</a> : <span className="text-muted-foreground">—</span>}
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-muted-foreground" />
            {email ? <a href={`mailto:${email}`} className="text-primary hover:underline break-all">{email}</a> : <span className="text-muted-foreground">—</span>}
          </div>
        </div>
      </div>

      {zoom && fotoUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setZoom(false)}>
          <img src={fotoUrl} alt="Fotografía ampliada" className="max-h-full max-w-full object-contain" />
          <Button size="sm" variant="secondary" className="absolute top-4 right-4" onClick={() => setZoom(false)}><X className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}

interface AwardJustification {
  id: string; tender_id: string; awarded_price: number; lowest_price: number;
  price_difference: number; motivo: string; created_by: string; created_at: string;
  lowest_supplier_id: string; awarded_supplier_id: string;
}
interface AwardReply {
  id: string; justification_id: string; author_id: string;
  mensaje: string; evidencia_url: string | null; created_at: string;
}

function AwardConversation({ tenderId, canManage, currentUserId }: { tenderId: string; canManage: boolean; currentUserId: string | null }) {
  const [just, setJust] = useState<AwardJustification | null>(null);
  const [reply, setReply] = useState<AwardReply | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: j } = await supabase
      .from("tender_award_justifications")
      .select("*").eq("tender_id", tenderId).maybeSingle();
    setJust((j as AwardJustification | null) ?? null);
    if (j) {
      const { data: r } = await supabase
        .from("tender_award_replies")
        .select("*").eq("justification_id", (j as AwardJustification).id).maybeSingle();
      setReply((r as AwardReply | null) ?? null);
    } else {
      setReply(null);
    }
    setLoading(false);
  }, [tenderId]);

  useEffect(() => { load(); }, [load]);

  if (loading || !just) return null;
  const isAffectedSupplier = currentUserId && just.lowest_supplier_id === currentUserId;
  if (!canManage && !isAffectedSupplier) return null;

  const openEvidencia = async (path: string) => {
    const { data, error } = await supabase.storage.from("cotizaciones").createSignedUrl(path, 60);
    if (error || !data) { toast.error(error?.message ?? "No se pudo abrir"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const sendReply = async () => {
    if (!currentUserId || !just) return;
    const text = msg.trim();
    if (!text) { toast.error("Escribe tu respuesta"); return; }
    setSending(true);
    try {
      let evidencia_url: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() ?? "bin";
        const path = `award-replies/${just.id}/${currentUserId}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("cotizaciones").upload(path, file, { upsert: false });
        if (upErr) throw upErr;
        evidencia_url = path;
      }
      const { error } = await supabase.from("tender_award_replies").insert({
        justification_id: just.id, author_id: currentUserId, mensaje: text, evidencia_url,
      });
      if (error) throw error;
      toast.success("Respuesta enviada");
      setMsg(""); setFile(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo enviar la respuesta");
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" /> Conversación — Derecho de réplica</CardTitle>
        <p className="text-sm text-muted-foreground">Justificación de la selección y respuesta del licitante afectado. Los mensajes no se pueden editar ni eliminar.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border p-3 bg-warning/5 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-sm font-medium flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" /> Justificación de Compras</div>
            <div className="text-xs text-muted-foreground">{new Date(just.created_at).toLocaleString("es-MX")}</div>
          </div>
          <div className="grid sm:grid-cols-3 gap-2 text-xs">
            <div><div className="text-muted-foreground">Precio ganador</div><div className="font-medium">{money(just.awarded_price)}</div></div>
            <div><div className="text-muted-foreground">Precio más bajo recibido</div><div className="font-medium">{money(just.lowest_price)}</div></div>
            <div><div className="text-muted-foreground">Diferencia</div><div className="font-medium text-warning">{money(just.price_difference)}</div></div>
          </div>
          <div className="text-sm whitespace-pre-wrap">{just.motivo}</div>
        </div>

        {reply ? (
          <div className="rounded-md border p-3 bg-primary/5 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="text-sm font-medium">Respuesta del licitante</div>
              <div className="text-xs text-muted-foreground">{new Date(reply.created_at).toLocaleString("es-MX")}</div>
            </div>
            <div className="text-sm whitespace-pre-wrap">{reply.mensaje}</div>
            {reply.evidencia_url && (
              <Button size="sm" variant="outline" onClick={() => openEvidencia(reply.evidencia_url!)}>
                <FileText className="h-4 w-4 mr-1.5" /> Ver evidencia
              </Button>
            )}
          </div>
        ) : isAffectedSupplier ? (
          <div className="rounded-md border p-3 space-y-2">
            <Label htmlFor="reply-msg">Tu respuesta (solo puedes responder una vez)</Label>
            <Textarea id="reply-msg" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Escribe tu comentario…" />
            <div className="space-y-1">
              <Label className="text-xs">Evidencia (opcional)</Label>
              <Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
            <div className="flex justify-end">
              <Button onClick={sendReply} disabled={sending || !msg.trim()}>{sending ? "Enviando…" : "Enviar respuesta"}</Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">El licitante afectado aún no ha respondido.</p>
        )}
      </CardContent>
    </Card>
  );
}

