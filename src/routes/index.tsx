import { pageHead } from "@/lib/page-head";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/")({
  head: () => pageHead("Compras — Sistema de Gestión", "Sistema de gestión de compras con control de roles y aprobaciones."),
  component: Index,
});

function Index() {
  const { session, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Cargando…</div>;
  return session ? <Navigate to="/dashboard" /> : <Navigate to="/auth" search={{ next: undefined }} />;
}
