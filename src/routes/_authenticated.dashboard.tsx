import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Clock, ShoppingBag, Truck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Compras" }] }),
  component: Dashboard,
});

interface Stats { total_usuarios: number; pendientes: number; compradores_activos: number; proveedores_activos: number; }

function Dashboard() {
  const { profile } = useAuth();
  if (!profile) return null;

  if (profile.rol === "admin") return <AdminDashboard />;
  if (profile.rol === "compras") return <SimpleWelcome titulo="Bienvenido al portal de Compras" subtitulo="Aquí gestionarás las operaciones de tu área." />;
  return <SimpleWelcome titulo="Bienvenido proveedor" subtitulo={`Empresa: ${profile.empresa ?? "-"}`} />;
}

function SimpleWelcome({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
      <p className="text-muted-foreground">{subtitulo}</p>
    </div>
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
