import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Star, MessageSquare, Building2, Mail, Phone } from "lucide-react";

export const Route = createFileRoute("/_authenticated/my-evaluations")({
  head: () => ({
    meta: [
      { title: "Mis evaluaciones — Proveedor" },
      { name: "description", content: "Consulta las evaluaciones de calidad recibidas y responde una sola vez a cada una." },
      { property: "og:title", content: "Mis evaluaciones — Proveedor" },
      { property: "og:description", content: "Calificaciones recibidas por tus entregas y derecho de réplica." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MyEvaluationsPage,
});

interface MyEvaluation {
  id: string;
  created_at: string;
  calificacion: number;
  comentario: string;
  material_nombre: string;
  fecha_compra: string;
  reply_id: string | null;
  reply_mensaje: string | null;
  reply_created_at: string | null;
  empresa: string | null;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
}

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

function MyEvaluationsPage() {
  const { isProveedor } = usePermissions();
  const [rows, setRows] = useState<MyEvaluation[] | null>(null);
  const [score, setScore] = useState<{ promedio: number | null; total: number } | null>(null);
  const [replyOf, setReplyOf] = useState<MyEvaluation | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [eR, sR] = await Promise.all([
      supabase.rpc("list_my_evaluations"),
      supabase.rpc("my_supplier_score"),
    ]);
    if (eR.error) toast.error(eR.error.message);
    setRows((eR.data as MyEvaluation[]) ?? []);
    const s = (sR.data as { promedio: number | null; total: number }[] | null)?.[0];
    if (s) setScore(s);
  }, []);

  useEffect(() => { if (isProveedor) load(); }, [isProveedor, load]);

  if (!isProveedor) return <Navigate to="/dashboard" />;

  const submitReply = async () => {
    if (!replyOf) return;
    if (!mensaje.trim()) { toast.error("Escribe tu respuesta"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("reply_purchase_evaluation", {
      _evaluation_id: replyOf.id,
      _mensaje: mensaje.trim(),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Respuesta enviada — no podrá modificarse");
    setReplyOf(null);
    setMensaje("");
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Evaluaciones</h1>
        <p className="text-muted-foreground">Calificaciones recibidas por tus entregas. Puedes responder una sola vez a cada evaluación.</p>
      </div>

      {score && score.total > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Mi score histórico</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-3">
            <Stars value={Math.round(Number(score.promedio ?? 0))} />
            <span className="text-sm text-muted-foreground">{Number(score.promedio ?? 0).toFixed(2)} / 5 · {score.total} evaluaciones</span>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {rows === null && <p className="text-muted-foreground">Cargando…</p>}
        {rows?.length === 0 && <p className="text-muted-foreground">Aún no tienes evaluaciones.</p>}
        {rows?.map((e) => (
          <Card key={e.id}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <CardTitle className="text-lg">{e.material_nombre}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Pedido del {e.fecha_compra} · Evaluado el {new Date(e.created_at).toLocaleString("es-MX")}
                  </p>
                </div>
                <Stars value={e.calificacion} />
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 grid sm:grid-cols-2 gap-1.5 text-xs">
                <div className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-muted-foreground" /><span className="font-medium">{e.empresa ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Contacto: </span><span className="font-medium">{e.contacto ?? "—"}</span></div>
                <div className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{e.telefono ?? "—"}</div>
                <div className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{e.email ?? "—"}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground mb-1">Comentario del comprador</div>
                <p className="rounded-md border p-3 whitespace-pre-wrap">{e.comentario}</p>
              </div>
              {e.reply_id ? (
                <div>
                  <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" /> Tu respuesta · {new Date(e.reply_created_at!).toLocaleString("es-MX")}
                  </div>
                  <p className="rounded-md border p-3 bg-primary/5 whitespace-pre-wrap">{e.reply_mensaje}</p>
                </div>
              ) : (
                <Button size="sm" onClick={() => { setReplyOf(e); setMensaje(""); }}>
                  <MessageSquare className="h-4 w-4 mr-1.5" /> Responder
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!replyOf} onOpenChange={(o) => { if (!o && !busy) setReplyOf(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Responder evaluación</DialogTitle></DialogHeader>
          {replyOf && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><b>{replyOf.material_nombre}</b></div>
                <div><span className="text-muted-foreground">Calificación: </span><b>{replyOf.calificacion}/5</b></div>
                <div><span className="text-muted-foreground">Comentario: </span>{replyOf.comentario}</div>
              </div>
              <div className="space-y-1.5">
                <Label>Tu respuesta o aclaración *</Label>
                <Textarea rows={5} value={mensaje} onChange={(ev) => setMensaje(ev.target.value)}
                  placeholder="Explica o aclara lo ocurrido. Solo puedes responder una vez." />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReplyOf(null)} disabled={busy}>Cancelar</Button>
            <Button onClick={submitReply} disabled={busy || !mensaje.trim()}>{busy ? "Enviando…" : "Enviar respuesta"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
