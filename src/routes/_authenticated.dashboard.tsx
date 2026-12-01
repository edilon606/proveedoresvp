import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PriceComparison } from "@/components/dashboard/PriceComparison";
import { Users, Clock, ShoppingBag, Truck, MessageSquare, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard — Compras", "Indicadores y comparativo de precios de compra y licitación."),
  component: Dashboard,
});

interface Stats { total_usuarios: number; pendientes: number; compradores_activos: number; proveedores_activos: number; }

function Dashboard() {
  const { profile } = useAuth();
  if (!profile) return null;

  if (profile.rol === "admin") return <div className="space-y-8"><AdminDashboard /><PriceComparison /></div>;
  if (profile.rol === "compras") return (
    <div className="space-y-8">
      <SimpleWelcome titulo={`Hola, ${profile.nombre}`} subtitulo="Consulta cómo se comparan tus precios de compra con las licitaciones adjudicadas." />
      <PriceComparison />
    </div>
  );
  return (
    <div className="space-y-6">
      <SimpleWelcome titulo="Bienvenido proveedor" subtitulo={`Empresa: ${profile.empresa ?? "-"}`} />
      <SupplierAwardMessages supplierId={profile.id} />
      <PriceComparison />
    </div>
  );
}

function SimpleWelcome({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
      <p className="text-muted-foreground">{subtitulo}</p>
    </div>
  );
}

interface AwardMsg {
  id: string; tender_id: string; awarded_price: number; lowest_price: number;
  price_difference: number; motivo: string; created_at: string;
  material_nombre: string | null;
  hasReply: boolean;
}

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

function SupplierAwardMessages({ supplierId }: { supplierId: string }) {
  const [items, setItems] = useState<AwardMsg[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: js } = await supabase
        .from("tender_award_justifications")
        .select("id, tender_id, awarded_price, lowest_price, price_difference, motivo, created_at")
        .eq("lowest_supplier_id", supplierId)
        .order("created_at", { ascending: false });
      const list = (js ?? []) as Array<Omit<AwardMsg, "material_nombre" | "hasReply">>;
      if (list.length === 0) { setItems([]); setLoading(false); return; }
      const tenderIds = list.map((r) => r.tender_id);
      const justIds = list.map((r) => r.id);
      const [{ data: tenders }, { data: replies }] = await Promise.all([
        supabase.from("tenders").select("id, material_id").in("id", tenderIds),
        supabase.from("tender_award_replies").select("justification_id").in("justification_id", justIds),
      ]);
      const materialIds = Array.from(new Set((tenders ?? []).map((t) => t.material_id)));
      const { data: materials } = materialIds.length
        ? await supabase.from("materials").select("id, nombre").in("id", materialIds)
        : { data: [] as { id: string; nombre: string }[] };
      const matById: Record<string, string> = {};
      (materials ?? []).forEach((m) => { matById[m.id] = m.nombre; });
      const tenderMat: Record<string, string | null> = {};
      (tenders ?? []).forEach((t) => { tenderMat[t.id] = matById[t.material_id] ?? null; });
      const repliedIds = new Set((replies ?? []).map((r) => r.justification_id));
      setItems(list.map((r) => ({
        ...r,
        material_nombre: tenderMat[r.tender_id] ?? null,
        hasReply: repliedIds.has(r.id),
      })));
      setLoading(false);
    })();
  }, [supplierId]);

  if (loading) return null;
  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" /> Mensajes de Licitaciones</CardTitle>
        <p className="text-sm text-muted-foreground">Licitaciones en las que tu oferta fue la más económica pero no resultó adjudicada.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((m) => (
          <div key={m.id} className="rounded-md border p-3 space-y-2">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <div className="font-medium">{m.material_nombre ?? "Licitación"}</div>
                <div className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString("es-MX")}</div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 text-warning px-2 py-0.5 text-xs font-medium">
                <AlertTriangle className="h-3 w-3" /> No fuiste seleccionado
              </span>
            </div>
            <div className="grid sm:grid-cols-3 gap-2 text-xs">
              <div><div className="text-muted-foreground">Tu precio (más bajo)</div><div className="font-medium">{money(m.lowest_price)}</div></div>
              <div><div className="text-muted-foreground">Precio ganador</div><div className="font-medium">{money(m.awarded_price)}</div></div>
              <div><div className="text-muted-foreground">Diferencia</div><div className="font-medium text-warning">{money(m.price_difference)}</div></div>
            </div>
            <div className="text-sm"><span className="text-muted-foreground">Motivo registrado por Compras: </span><span className="whitespace-pre-wrap">{m.motivo}</span></div>
            <div className="flex justify-end">
              <Link to="/tenders/$id" params={{ id: m.tender_id }}>
                <Button size="sm" variant={m.hasReply ? "outline" : "default"}>
                  {m.hasReply ? "Ver conversación" : "Responder"}
                </Button>
              </Link>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.rpc("admin_stats").then(({ data, error }) => {
      if (!error && data && data[0]) setStats(data[0] as Stats);
      setLoading(false);
    });
  }, []);

  const cards = [
    { label: "Total usuarios", value: stats?.total_usuarios ?? 0, icon: Users, color: "text-primary" },
    { label: "Pendientes", value: stats?.pendientes ?? 0, icon: Clock, color: "text-warning" },
    { label: "Compradores activos", value: stats?.compradores_activos ?? 0, icon: ShoppingBag, color: "text-success" },
    { label: "Proveedores activos", value: stats?.proveedores_activos ?? 0, icon: Truck, color: "text-chart-5" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Panel administrativo</h1>
        <p className="text-muted-foreground">Resumen del sistema</p>
      </div>
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
              <c.icon className={`h-4 w-4 ${c.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{loading ? "…" : c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
