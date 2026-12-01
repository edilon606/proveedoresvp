import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Package, Gavel, TrendingDown, TrendingUp, Search, Building2, Tag, PiggyBank } from "lucide-react";

interface Row {
  material_id: string; material_nombre: string; unidad: string;
  department_id: string; department_nombre: string;
  category_id: string | null; category_nombre: string | null;
  precio_actual: number | null; fecha_compra: string | null; proveedor_compra: string | null;
  precio_adjudicado: number | null; fecha_adjudicacion: string | null; proveedor_adjudicado: string | null;
}

const money = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n) + " MXN";
const fmtDate = (d: string) => new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

export function PriceComparison() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dep, setDep] = useState("all");
  const [mat, setMat] = useState("all");
  const [cat, setCat] = useState("all");
  const [adj, setAdj] = useState("all");

  useEffect(() => {
    supabase.rpc("dashboard_price_comparison").then(({ data, error }) => {
      if (error) setError("No se pudo cargar el comparativo de precios.");
      else setRows((data ?? []) as Row[]);
      setLoading(false);
    });
  }, []);

  const deps = useMemo(() => Array.from(new Map(rows.map((r) => [r.department_id, r.department_nombre])).entries()), [rows]);
  const cats = useMemo(() => Array.from(new Map(rows.filter((r) => r.category_id).map((r) => [r.category_id!, r.category_nombre ?? ""])).entries()), [rows]);
  const mats = useMemo(() => rows.filter((r) => dep === "all" || r.department_id === dep), [rows, dep]);

  const filtered = rows.filter((r) =>
    (!q || r.material_nombre.toLowerCase().includes(q.toLowerCase())) &&
    (dep === "all" || r.department_id === dep) &&
    (mat === "all" || r.material_id === mat) &&
    (cat === "all" || r.category_id === cat) &&
    (adj === "all" || (adj === "con" ? r.precio_adjudicado != null : r.precio_adjudicado == null)));

  const conAdj = filtered.filter((r) => r.precio_adjudicado != null).length;
  const ahorros = filtered.filter((r) => r.precio_actual != null && r.precio_adjudicado != null && Number(r.precio_adjudicado) < Number(r.precio_actual)).length;

  const stats = [
    { label: "Insumos visibles", value: filtered.length, icon: Package, tone: "bg-primary/10 text-primary" },
    { label: "Con licitación adjudicada", value: conAdj, icon: Gavel, tone: "bg-chart-5/10 text-chart-5" },
    { label: "Con ahorro en licitación", value: ahorros, icon: PiggyBank, tone: "bg-success/10 text-success" },
  ];

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Comparativo de precios</h2>
        <p className="text-sm text-muted-foreground">Precio actual de compra frente al último precio adjudicado en licitación.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="border-none shadow-sm">
            <CardContent className="flex items-center gap-3 p-4">
              <div className={`rounded-xl p-2.5 ${s.tone}`}><s.icon className="h-5 w-5" /></div>
              <div><div className="text-2xl font-semibold">{loading ? "…" : s.value}</div><div className="text-xs text-muted-foreground">{s.label}</div></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-none shadow-sm">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar insumo…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" aria-label="Buscar insumo" />
          </div>
          <Select value={dep} onValueChange={(v) => { setDep(v); setMat("all"); }}>
            <SelectTrigger aria-label="Departamento"><SelectValue placeholder="Departamento" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos los departamentos</SelectItem>{deps.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={mat} onValueChange={setMat}>
            <SelectTrigger aria-label="Insumo"><SelectValue placeholder="Insumo" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos los insumos</SelectItem>{mats.map((r) => <SelectItem key={r.material_id} value={r.material_id}>{r.material_nombre}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={cat} onValueChange={setCat}>
            <SelectTrigger aria-label="Categoría"><SelectValue placeholder="Categoría" /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas las categorías</SelectItem>{cats.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={adj} onValueChange={setAdj}>
            <SelectTrigger aria-label="Licitación"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Con y sin licitación</SelectItem>
              <SelectItem value="con">Con licitación adjudicada</SelectItem>
              <SelectItem value="sin">Sin licitación adjudicada</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {error ? <p className="text-sm text-destructive">{error}</p>
        : loading ? <p className="text-sm text-muted-foreground">Cargando comparativo…</p>
        : filtered.length === 0 ? (
          <Card className="border-dashed"><CardContent className="p-8 text-center text-sm text-muted-foreground">No hay insumos que coincidan con tu búsqueda.</CardContent></Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((r) => <ItemCard key={r.material_id} r={r} />)}
          </div>
        )}
    </section>
  );
}

function ItemCard({ r }: { r: Row }) {
  const actual = r.precio_actual != null ? Number(r.precio_actual) : null;
  const adj = r.precio_adjudicado != null ? Number(r.precio_adjudicado) : null;
  const diff = actual != null && adj != null ? adj - actual : null;
  const pct = diff != null && actual ? (diff / actual) * 100 : null;
  return (
    <Card className="border-none shadow-sm transition-shadow hover:shadow-md">
      <CardContent className="space-y-4 p-5">
        <div className="min-w-0">
          <div className="truncate font-semibold">{r.material_nombre}</div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" />{r.department_nombre}</span>
            {r.category_nombre && <span className="inline-flex items-center gap-1"><Tag className="h-3 w-3" />{r.category_nombre}</span>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-muted/60 p-3">
            <div className="text-xs text-muted-foreground">Precio actual de compra</div>
            {actual != null ? <>
              <div className="mt-1 font-semibold">{money(actual)}</div>
              <div className="text-[11px] text-muted-foreground">{r.proveedor_compra ?? ""}{r.fecha_compra ? ` · ${fmtDate(r.fecha_compra)}` : ""}</div>
            </> : <div className="mt-1 text-xs text-muted-foreground">Sin precio de compra registrado</div>}
          </div>
          <div className="rounded-lg bg-accent/50 p-3">
            <div className="text-xs text-muted-foreground">Último precio adjudicado</div>
            {adj != null ? <>
              <div className="mt-1 font-semibold">{money(adj)}</div>
              <div className="text-[11px] text-muted-foreground">{r.proveedor_adjudicado ?? ""}{r.fecha_adjudicacion ? ` · ${fmtDate(r.fecha_adjudicacion)}` : ""}</div>
            </> : <div className="mt-1 text-xs text-muted-foreground">Sin licitación adjudicada</div>}
          </div>
        </div>
        {diff != null && (
          <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${diff < 0 ? "bg-success/10 text-success" : diff > 0 ? "bg-warning/15 text-warning-foreground" : "bg-muted text-muted-foreground"}`}>
            <span className="inline-flex items-center gap-1.5">
              {diff < 0 ? <TrendingDown className="h-4 w-4" /> : diff > 0 ? <TrendingUp className="h-4 w-4" /> : null}
              {diff < 0 ? "Ahorro en licitación" : diff > 0 ? "Adjudicado más alto" : "Mismo precio"}
            </span>
            <span className="font-medium">{diff > 0 ? "+" : diff < 0 ? "-" : ""}{money(Math.abs(diff))}{pct != null ? ` (${pct > 0 ? "+" : ""}${pct.toFixed(1)}%)` : ""}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
