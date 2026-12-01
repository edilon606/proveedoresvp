import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, PackageCheck, PackageOpen, RefreshCw, Send, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { canReceiveSamples, SAMPLE_LABELS, validateSamplePhoto, type SampleState } from "@/lib/sample-rules";
import type { Database } from "@/integrations/supabase/types";

export type SampleRow = Database["public"]["Functions"]["list_tender_samples"]["Returns"][number];
const dateTime = (value: string | null) => value ? new Date(value).toLocaleString("es-MX") : "—";
const tones: Record<SampleState, string> = {
  pendiente_envio: "bg-muted text-muted-foreground",
  enviada: "bg-warning/15 text-warning-foreground border-warning/40",
  recibida: "bg-success/15 text-success border-success/40",
};

export function SamplePhoto({ path, alt, compact = false }: { path: string; alt: string; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(false);
  const load = useCallback(async () => {
    const result = await supabase.storage.from("muestras").createSignedUrl(path, 3600);
    setUrl(result.data?.signedUrl ?? null);
    setError(Boolean(result.error));
  }, [path]);
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 45 * 60 * 1000); return () => window.clearInterval(timer); }, [load]);
  if (!url) return <div className="text-sm text-muted-foreground">{error ? <Button variant="outline" size="sm" onClick={() => void load()}>Reintentar fotografía</Button> : "Cargando fotografía…"}</div>;
  return <>
    <Button variant="ghost" className={`h-auto w-full p-0 overflow-hidden border rounded-md ${compact ? "max-w-32" : ""}`} aria-label={`Ampliar ${alt}`} onClick={() => setZoom(true)}>
      <img src={url} alt={alt} className={`w-full object-contain bg-muted/20 ${compact ? "h-24" : "h-56"}`} onError={() => { setUrl(null); setError(true); }} />
    </Button>
    <Dialog open={zoom} onOpenChange={setZoom}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{alt}</DialogTitle></DialogHeader><img src={url} alt={alt} className="max-h-[70vh] w-full object-contain" /></DialogContent></Dialog>
  </>;
}

export function SampleProcess({ tenderId, onChanged }: { tenderId?: string; onChanged?: (rows: SampleRow[]) => void }) {
  const { profile } = useAuth();
  const staff = canReceiveSamples(profile?.rol, profile?.estado);
  const [rows, setRows] = useState<SampleRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | SampleState>("all");
  const [receiving, setReceiving] = useState<SampleRow | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef("");
  const load = useCallback(async () => {
    const result = await supabase.rpc("list_tender_samples", tenderId ? { _tender_id: tenderId } : {});
    if (result.error) { setError(result.error.message); return; }
    const next = result.data ?? [];
    setRows(next); setError(null);
    const signature = JSON.stringify(next);
    if (signature !== last.current) { last.current = signature; onChanged?.(next); }
  }, [tenderId, onChanged]);
  useEffect(() => {
    if (!profile) return;
    void load();
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [profile, load]);

  const receive = async () => {
    if (!receiving || busy) return;
    setBusy(true);
    try {
      const result = await supabase.rpc("receive_tender_sample", { _sample_id: receiving.id });
      if (result.error) throw result.error;
      setReceiving(null);
      toast.success("Recepción física de muestra confirmada");
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo confirmar la recepción"); }
    finally { setBusy(false); }
  };

  if (!staff && profile?.rol !== "proveedor") return <p className="text-muted-foreground">No tienes acceso a las muestras.</p>;
  const visible = rows?.filter((row) => filter === "all" || row.estado === filter);
  return <section className="space-y-5 min-w-0" aria-label={staff ? "Almacén de recepción" : "Envío de muestra"}>
    <div className="flex items-start justify-between gap-3">
      <h1 className={`${tenderId ? "text-xl" : "text-2xl sm:text-3xl"} font-semibold flex items-start gap-2`}>
        {staff ? <PackageCheck className="h-7 w-7 shrink-0" /> : <PackageOpen className="h-7 w-7 shrink-0" />}
        {staff ? "ALMACÉN DE RECEPCIÓN" : "ENVÍO DE MUESTRA"}
      </h1>
      <Button variant="ghost" size="icon" aria-label="Actualizar muestras" title="Actualizar muestras" onClick={() => void load()}><RefreshCw /></Button>
    </div>
    {!tenderId && <div className="flex flex-wrap gap-2" aria-label="Filtrar muestras">
      {(["all", "pendiente_envio", "enviada", "recibida"] as const).map((value) => <Button key={value} variant={filter === value ? "secondary" : "outline"} size="sm" aria-pressed={filter === value} onClick={() => setFilter(value)}>
        {value === "all" ? "Todas" : value === "pendiente_envio" ? "Pendientes de envío" : value === "enviada" ? "Pendientes de recepción" : "Recibidas"}
        <span className="tabular-nums">{rows?.filter((row) => value === "all" || row.estado === value).length ?? 0}</span>
      </Button>)}
    </div>}
    {error && <div role="alert" className="text-destructive flex flex-wrap items-center gap-2">No se pudieron cargar las muestras. <Button variant="outline" size="sm" onClick={() => void load()}>Reintentar</Button></div>}
    {rows === null && !error && <p className="text-muted-foreground" role="status">Cargando muestras…</p>}
    {visible?.length === 0 && <div className="border-y py-10 text-center text-muted-foreground"><PackageOpen className="mx-auto mb-3 h-8 w-8" />No hay muestras {filter === "enviada" ? "pendientes de recepción" : filter === "recibida" ? "recibidas" : "en esta sección"}.</div>}
    <div className={`grid gap-4 ${tenderId ? "" : "lg:grid-cols-2"}`}>
      {visible?.map((row) => <SampleItem key={row.id} row={row} staff={staff} onSent={load} onReceive={() => setReceiving(row)} />)}
    </div>
    <Dialog open={receiving !== null} onOpenChange={(open) => { if (!open && !busy) setReceiving(null); }}><DialogContent>
      <DialogHeader><DialogTitle>Confirmar recepción de muestra</DialogTitle></DialogHeader>
      <p>¿Confirmas que recibiste físicamente esta muestra?</p>
      <p className="text-sm text-muted-foreground">{receiving?.material_nombre} · {receiving?.supplier_nombre}</p>
      <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setReceiving(null)}>Cancelar</Button><Button disabled={busy} onClick={receive}>{busy ? "Confirmando…" : "Sí, recibí la muestra"}</Button></DialogFooter>
    </DialogContent></Dialog>
  </section>;
}

function SampleItem({ row, staff, onSent, onReceive }: { row: SampleRow; staff: boolean; onSent: () => Promise<void>; onReceive: () => void }) {
  const { profile } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const state = row.estado as SampleState;
  const send = async () => {
    if (busy || !profile) return;
    const invalid = validateSamplePhoto(file);
    if (invalid || !file) { toast.error(invalid ?? "Debes cargar una fotografía"); return; }
    setBusy(true);
    try {
      let path = uploaded.current?.file === file ? uploaded.current.path : null;
      if (!path) {
        const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
        path = `${profile.id}/${row.quote_id}/${crypto.randomUUID()}.${ext}`;
        const result = await supabase.storage.from("muestras").upload(path, file, { contentType: file.type, upsert: false });
        if (result.error) throw result.error;
        uploaded.current = { file, path };
      }
      const result = await supabase.rpc("send_tender_sample", { _sample_id: row.id, _foto_path: path });
      if (result.error) throw result.error;
      setFile(null);
      toast.success("Muestra enviada. Pendiente de recepción física en almacén.");
      await onSent();
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo enviar la muestra"); }
    finally { setBusy(false); }
  };
  return <Card className="rounded-lg min-w-0">
    <CardHeader className="space-y-3">
      <Badge variant="outline" className={`self-start whitespace-normal ${tones[state]}`}>{SAMPLE_LABELS[state]}</Badge>
      <CardTitle className="text-xl break-words">{row.material_nombre}</CardTitle>
      <div className="text-sm break-words"><span className="text-muted-foreground">Proveedor: </span>{row.supplier_nombre}</div>
      <div className="text-sm"><span className="text-muted-foreground">Departamento: </span>{row.department_nombre}</div>
      <Link to="/tenders/$id" params={{ id: row.tender_id }} className="text-sm text-primary underline break-all">Licitación {row.tender_id}</Link>
    </CardHeader>
    <CardContent className="space-y-4">
      {row.foto_path ? <SamplePhoto path={row.foto_path} alt={`Fotografía de la muestra: ${row.material_nombre}`} /> : preview ? <img src={preview} alt="Fotografía de la muestra por enviar" className="h-56 w-full object-contain border rounded-md bg-muted/20" /> : <div className="h-36 flex items-center justify-center gap-2 border border-dashed rounded-md text-muted-foreground"><Camera className="h-5 w-5" />Sin fotografía de muestra</div>}
      <ol className="space-y-3 text-sm border-l pl-4" aria-label="Seguimiento de la muestra">
        <li><span className="font-medium">Recomendación de Compras</span><div className="text-muted-foreground">{dateTime(row.recommended_at)} · {row.recommended_nombre || "—"}</div></li>
        <li><span className="font-medium">Aprobación de Administrador</span><div className="text-muted-foreground">{dateTime(row.approved_at)} · {row.approved_nombre || "—"}</div></li>
        <li><span className="font-medium">Muestra pendiente de envío</span><div className="text-muted-foreground">{dateTime(row.created_at)}</div></li>
        {row.sent_at && <li><span className="font-medium inline-flex items-center gap-1"><Truck className="h-4 w-4" />Muestra enviada</span><div className="text-muted-foreground">{dateTime(row.sent_at)} · {row.sent_nombre}</div></li>}
        {row.received_at && <li><span className="font-medium inline-flex items-center gap-1 text-success"><CheckCircle2 className="h-4 w-4" />Muestra recibida por almacén</span><div className="text-muted-foreground">{dateTime(row.received_at)} · {row.received_nombre}</div></li>}
      </ol>
      {row.can_send && profile?.id === row.supplier_id && <div className="border-t pt-4 space-y-3">
        <Label htmlFor={`sample-photo-${row.id}`}>Fotografía de la muestra *</Label>
        <Input id={`sample-photo-${row.id}`} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
          const next = event.target.files?.[0] ?? null;
          const invalid = next ? validateSamplePhoto(next) : null;
          if (invalid) { toast.error(invalid); event.target.value = ""; setFile(null); return; }
          setFile(next);
        }} />
        <Button className="w-full" disabled={busy} onClick={send}><Send />{busy ? "Enviando…" : "ENVIAR MUESTRA"}</Button>
      </div>}
      {staff && state === "enviada" && <Button className="w-full h-auto min-h-10 whitespace-normal py-3" onClick={onReceive}><PackageCheck className="shrink-0" />CONFIRMAR RECEPCIÓN DE MUESTRA</Button>}
    </CardContent>
  </Card>;
}