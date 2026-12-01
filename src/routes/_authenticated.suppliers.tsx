import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Search, Users, CheckCircle2, Clock, XCircle, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/suppliers")({
  head: () => pageHead("Proveedores — Compras", "Directorio de proveedores y su estado de aprobación."),
  component: SuppliersPage,
});

interface Supplier {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  estado: "pendiente" | "aprobado" | "licitante" | "rechazado" | "inactivo";
  empresa: string | null;
  rfc: string | null;
  telefono: string | null;
  created_at: string;
}
interface Stats { total: number; activos: number; licitantes: number; pendientes: number; rechazados: number; }

const STATUS_LABEL: Record<string, string> = {
  aprobado: "Proveedor Aprobado",
  licitante: "Licitante",
  inactivo: "Inactivo",
  pendiente: "Pendiente",
  rechazado: "Inactivo",
};

function SuppliersPage() {
  const { canManageSuppliers } = usePermissions();
  const [rows, setRows] = useState<Supplier[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [filter, setFilter] = useState<"licitantes" | "aprobados" | "inactivos" | "todos">("todos");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const [{ data: list, error: e1 }, { data: stat, error: e2 }] = await Promise.all([
      supabase.rpc("list_suppliers"),
      supabase.rpc("suppliers_stats"),
    ]);
    if (e1) toast.error(e1.message); else setRows((list as Supplier[]) ?? []);
    if (e2) toast.error(e2.message); else if (stat && stat[0]) setStats(stat[0] as Stats);
  }, []);

  useEffect(() => { if (canManageSuppliers) load(); }, [canManageSuppliers, load]);

  const filtered = useMemo(() => {
    if (!rows) return null;
    let r = rows;
    if (filter === "aprobados") r = r.filter((s) => s.estado === "aprobado");
    else if (filter === "licitantes") r = r.filter((s) => s.estado === "licitante");
    else if (filter === "inactivos") r = r.filter((s) => s.estado === "inactivo" || s.estado === "rechazado" || s.estado === "pendiente");
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      r = r.filter((s) =>
        (s.empresa ?? "").toLowerCase().includes(needle) ||
        (s.rfc ?? "").toLowerCase().includes(needle) ||
        `${s.nombre} ${s.apellido}`.toLowerCase().includes(needle) ||
        s.email.toLowerCase().includes(needle)
      );
    }
    return r;
  }, [rows, filter, q]);

  if (!canManageSuppliers) return <Navigate to="/dashboard" />;

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pendiente: "bg-warning/15 text-warning-foreground border-warning/40",
      licitante: "bg-chart-5/15 text-chart-5 border-chart-5/40",
      aprobado: "bg-success/15 text-success border-success/40",
      rechazado: "bg-muted text-muted-foreground border-muted",
      inactivo: "bg-muted text-muted-foreground border-muted",
    };
    return <Badge variant="outline" className={`capitalize ${map[s]}`}>{STATUS_LABEL[s] ?? s}</Badge>;
  };

  const cards = [
    { label: "Total", value: stats?.total ?? 0, icon: Users, color: "text-primary" },
    { label: "Aprobados", value: stats?.activos ?? 0, icon: CheckCircle2, color: "text-success" },
    { label: "Licitantes", value: stats?.licitantes ?? 0, icon: Clock, color: "text-chart-5" },
    { label: "Inactivos", value: stats?.rechazados ?? 0, icon: XCircle, color: "text-muted-foreground" },
  ];

  const recent = rows?.slice(0, 5) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Proveedores</h1>
        <p className="text-muted-foreground">Gestiona los proveedores del sistema</p>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
              <c.icon className={`h-4 w-4 ${c.color}`} />
            </CardHeader>
            <CardContent><div className="text-3xl font-bold">{c.value}</div></CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <CardTitle>Listado</CardTitle>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar empresa, RFC, contacto…" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </div>
            <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)} className="mt-3">
              <TabsList>
                <TabsTrigger value="todos">Todos</TabsTrigger>
                <TabsTrigger value="licitantes">Licitantes</TabsTrigger>
                <TabsTrigger value="aprobados">Aprobados</TabsTrigger>
                <TabsTrigger value="inactivos">Inactivos</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead className="hidden md:table-cell">RFC</TableHead>
                    <TableHead className="hidden sm:table-cell">Contacto</TableHead>
                    <TableHead className="hidden lg:table-cell">Teléfono</TableHead>
                    <TableHead className="hidden lg:table-cell">Correo</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered === null && <TableRow><TableCell colSpan={7} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                  {filtered?.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-6 text-muted-foreground">Sin resultados</TableCell></TableRow>}
                  {filtered?.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.empresa ?? "—"}</TableCell>
                      <TableCell className="hidden md:table-cell">{s.rfc ?? "—"}</TableCell>
                      <TableCell className="hidden sm:table-cell">{s.nombre} {s.apellido}</TableCell>
                      <TableCell className="hidden lg:table-cell text-muted-foreground">{s.telefono ?? "—"}</TableCell>
                      <TableCell className="hidden lg:table-cell text-muted-foreground">{s.email}</TableCell>
                      <TableCell>{statusBadge(s.estado)}</TableCell>
                      <TableCell className="text-right">
                        <Link to="/suppliers/$id" params={{ id: s.id }}>
                          <Button size="sm" variant="ghost"><ChevronRight className="h-4 w-4" /></Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Últimos registros</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {recent.length === 0 && <p className="text-sm text-muted-foreground">Sin proveedores aún.</p>}
            {recent.map((s) => (
              <Link key={s.id} to="/suppliers/$id" params={{ id: s.id }} className="flex items-center justify-between rounded-md p-2 hover:bg-accent">
                <div>
                  <div className="font-medium text-sm">{s.empresa ?? `${s.nombre} ${s.apellido}`}</div>
                  <div className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleDateString("es-MX")}</div>
                </div>
                {statusBadge(s.estado)}
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
