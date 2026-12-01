import { pageHead } from "@/lib/page-head";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type Profile } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Check, X, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => pageHead("Aprobaciones — Compras", "Revisión de cuentas pendientes por el Administrador."),
  component: ApprovalsPage,
});

interface Row extends Profile {
  created_at: string;
}

function ApprovalsPage() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id,nombre,apellido,email,rol,estado,empresa,rfc,telefono,created_at")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setRows((data as Row[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (profile && profile.rol !== "admin") return <Navigate to="/dashboard" />;

  const setStatus = async (id: string, estado: "aprobado" | "rechazado") => {
    setActingId(id);
    const { error } = await supabase.rpc("set_user_status", { _user_id: id, _status: estado });
    if (error) toast.error(error.message);
    else {
      toast.success(estado === "aprobado" ? "Usuario aprobado" : "Usuario rechazado");
      await load();
    }
    setActingId(null);
  };

  const deleteUser = async (id: string) => {
    setActingId(id);
    const { error } = await supabase.rpc("admin_delete_user", { _user_id: id });
    if (error) toast.error(error.message);
    else {
      toast.success("Usuario eliminado");
      await load();
    }
    setActingId(null);
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pendiente: "bg-warning/15 text-warning-foreground border-warning/40",
      aprobado: "bg-success/15 text-success border-success/40",
      rechazado: "bg-destructive/15 text-destructive border-destructive/40",
    };
    return <Badge variant="outline" className={`capitalize ${map[s] ?? ""}`}>{s}</Badge>;
  };

  const fmtDate = (d: string) => new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Aprobaciones</h1>
        <p className="text-muted-foreground">Gestiona las solicitudes de registro</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Usuarios</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Apellido</TableHead>
                  <TableHead className="hidden md:table-cell">Empresa</TableHead>
                  <TableHead className="hidden sm:table-cell">Correo</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden lg:table-cell">Registro</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Cargando…</TableCell></TableRow>
                )}
                {rows && rows.length === 0 && (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Sin usuarios</TableCell></TableRow>
                )}
                {rows?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.nombre}</TableCell>
                    <TableCell>{u.apellido}</TableCell>
                    <TableCell className="hidden md:table-cell text-muted-foreground">{u.empresa ?? "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="capitalize">{u.rol}</TableCell>
                    <TableCell>{statusBadge(u.estado)}</TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground">{fmtDate(u.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {u.estado === "pendiente" && (
                          <>
                            <Button size="sm" variant="outline" disabled={actingId === u.id} onClick={() => setStatus(u.id, "aprobado")}>
                              <Check className="h-3.5 w-3.5 mr-1" /> Aprobar
                            </Button>
                            <Button size="sm" variant="outline" disabled={actingId === u.id} onClick={() => setStatus(u.id, "rechazado")}>
                              <X className="h-3.5 w-3.5 mr-1" /> Rechazar
                            </Button>
                          </>
                        )}
                        {profile && u.id !== profile.id && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="sm" variant="ghost" disabled={actingId === u.id} className="text-destructive hover:text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Deseas eliminar este usuario?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Se eliminará a {u.nombre} {u.apellido} ({u.email}) y sus registros asociados (categorías, cotizaciones). Esta acción no se puede deshacer.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteUser(u.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
