import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, CheckCircle2, XCircle, MessageSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/my-appointments")({
  head: () => ({ meta: [{ title: "Mis citas" }] }),
  component: MyAppointmentsPage,
});

type EstadoCita = "pendiente" | "confirmada" | "reagendada" | "realizada" | "cancelada";
interface Appointment {
  id: string; fecha: string; hora: string; lugar: string | null;
  contacto: string | null; observaciones: string | null; estado: EstadoCita;
}

const badgeCls: Record<EstadoCita, string> = {
  pendiente: "bg-muted text-muted-foreground",
  confirmada: "bg-success/15 text-success border-success/40",
  reagendada: "bg-warning/15 text-warning border-warning/40",
  realizada: "bg-primary/15 text-primary border-primary/40",
  cancelada: "bg-destructive/15 text-destructive border-destructive/40",
};

function MyAppointmentsPage() {
  const { profile } = useAuth();
  const { isProveedor } = usePermissions();
  const [rows, setRows] = useState<Appointment[] | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data, error } = await supabase.from("supplier_appointments")
      .select("id,fecha,hora,lugar,contacto,observaciones,estado")
      .eq("supplier_id", profile.id).order("fecha").order("hora");
    if (error) { toast.error(error.message); return; }
    setRows((data as Appointment[]) ?? []);
  }, [profile]);

  useEffect(() => { load(); }, [load]);

  const confirmar = async (a: Appointment) => {
    const { error } = await supabase.rpc("confirm_appointment", { _id: a.id });
    if (error) { toast.error(error.message); return; }
    toast.success("Asistencia confirmada");
    await load();
  };

  const solicitarCambio = async (a: Appointment) => {
    const comentarios = window.prompt("¿Por qué necesitas cambiar la fecha?");
    if (!comentarios) return;
    const { error } = await supabase.rpc("request_appointment_change", { _id: a.id, _comentarios: comentarios });
    if (error) { toast.error(error.message); return; }
    toast.success("Solicitud enviada");
    await load();
  };

  const cancelar = async (a: Appointment) => {
    if (!confirm("¿Cancelar esta cita?")) return;
    const { error } = await supabase.rpc("cancel_appointment", { _id: a.id, _comentarios: undefined });
    if (error) { toast.error(error.message); return; }
    toast.success("Cita cancelada");
    await load();
  };

  if (!isProveedor) return <div className="text-muted-foreground">Sección exclusiva para proveedores.</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><CalendarDays className="h-7 w-7" /> Mis citas</h1>
        <p className="text-muted-foreground">Citas agendadas contigo. Confirma tu asistencia o solicita un cambio de fecha.</p>
      </div>

      {rows === null && <p className="text-muted-foreground">Cargando…</p>}
      {rows?.length === 0 && <Card><CardContent className="py-8 text-center text-muted-foreground">Aún no tienes citas asignadas.</CardContent></Card>}

      <div className="grid gap-4">
        {rows?.map((a) => (
          <Card key={a.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <CardTitle className="text-lg">
                  {new Date(a.fecha + "T00:00:00").toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {a.hora.slice(0, 5)}
                </CardTitle>
                <Badge variant="outline" className={badgeCls[a.estado]}>{a.estado}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div><span className="text-muted-foreground">Dirección: </span><span className="font-medium">{a.lugar ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Contacto: </span><span className="font-medium">{a.contacto ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Observaciones: </span>{a.observaciones ?? "—"}</div>
              </div>
              {a.estado !== "realizada" && a.estado !== "cancelada" && (
                <div className="flex gap-2 flex-wrap pt-2 border-t">
                  {a.estado !== "confirmada" && <Button size="sm" onClick={() => confirmar(a)}><CheckCircle2 className="h-4 w-4 mr-1" /> Confirmar asistencia</Button>}
                  <Button size="sm" variant="outline" onClick={() => solicitarCambio(a)}><MessageSquare className="h-4 w-4 mr-1" /> Solicitar cambio de fecha</Button>
                  {a.estado !== "confirmada" && <Button size="sm" variant="ghost" onClick={() => cancelar(a)}><XCircle className="h-4 w-4 mr-1" /> Cancelar</Button>}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
