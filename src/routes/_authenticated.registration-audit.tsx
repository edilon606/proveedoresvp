import { pageHead } from "@/lib/page-head";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/registration-audit")({
  head: () => pageHead("Seguridad de registro — Compras", "Teléfonos verificados, bloqueos e intentos de registro duplicados."),
  component: RegistrationAuditPage,
});

type Acct = { id: string; nombre: string; apellido: string; email: string; rol: string; estado: string; empresa: string | null; rfc: string | null; telefono_verificado: string | null; telefono_verificado_at: string | null; revision_duplicado: string | null };
type Block = { id: string; razon_social: string | null; rfc_norm: string | null; telefono: string | null; email: string | null; estado: string; activo: boolean; created_at: string; lifted_at: string | null };
type Ev = { id: string; evento: string; email: string | null; nombre: string | null; rfc: string | null; razon_social: string | null; telefono: string | null; detalle: string | null; created_at: string };

const EVENT_LABEL: Record<string, string> = {
  telefono_verificado_sms: "Código SMS validado",
  telefono_vinculado: "Celular vinculado a cuenta existente",
  telefono_rechazado_duplicado: "Celular rechazado (ya usado o bloqueado)",
  registro_completado: "Registro completado",
  registro_en_revision: "Registro enviado a revisión",
  registro_rechazado: "Registro rechazado por duplicidad",
  proveedor_bloqueado: "Proveedor bloqueado",
  proveedor_habilitado: "Proveedor habilitado",
};
const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("es-MX") : "—");

function RegistrationAuditPage() {
  const { profile } = useAuth();
  const [accts, setAccts] = useState<Acct[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [events, setEvents] = useState<Ev[]>([]);

  useEffect(() => {
    (async () => {
      const [a, b, e] = await Promise.all([
        supabase.from("profiles").select("id,nombre,apellido,email,rol,estado,empresa,rfc,telefono_verificado,telefono_verificado_at,revision_duplicado").order("created_at", { ascending: false }),
        supabase.from("blocked_identities").select("id,razon_social,rfc_norm,telefono,email,estado,activo,created_at,lifted_at").order("created_at", { ascending: false }),
        supabase.from("registration_audit").select("id,evento,email,nombre,rfc,razon_social,telefono,detalle,created_at").order("created_at", { ascending: false }).limit(300),
      ]);
      const err = a.error ?? b.error ?? e.error;
      if (err) toast.error(err.message);
      setAccts((a.data as Acct[]) ?? []); setBlocks((b.data as Block[]) ?? []); setEvents((e.data as Ev[]) ?? []);
    })();
  }, []);

  if (profile && profile.rol !== "admin") return <Navigate to="/dashboard" />;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <h1 className="text-2xl font-semibold">Seguridad de registro</h1>

      <Card>
        <CardHeader><CardTitle>Cuentas y teléfonos verificados</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Usuario</TableHead><TableHead>Razón social / RFC</TableHead><TableHead>Celular verificado</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
            <TableBody>
              {accts.map((r) => (
                <TableRow key={r.id}>
                  <TableCell><div className="font-medium">{r.nombre} {r.apellido}</div><div className="text-xs text-muted-foreground">{r.email} · {r.rol}</div></TableCell>
                  <TableCell>{r.empresa ?? "—"}<div className="text-xs text-muted-foreground">{r.rfc ?? ""}</div></TableCell>
                  <TableCell>{r.telefono_verificado ?? <span className="text-amber-700">Sin verificar</span>}<div className="text-xs text-muted-foreground">{fmt(r.telefono_verificado_at)}</div></TableCell>
                  <TableCell><Badge variant="outline">{r.estado}</Badge>{r.revision_duplicado && <div className="mt-1 text-xs text-amber-700">Revisar: {r.revision_duplicado}</div>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Historial de bloqueos</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          {blocks.length === 0 ? <p className="text-sm text-muted-foreground">Sin bloqueos registrados.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Empresa / RFC</TableHead><TableHead>Teléfono / correo</TableHead><TableHead>Bloqueado</TableHead><TableHead>Situación</TableHead></TableRow></TableHeader>
              <TableBody>
                {blocks.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.razon_social ?? "—"}<div className="text-xs text-muted-foreground">{b.rfc_norm ?? ""}</div></TableCell>
                    <TableCell>{b.telefono ?? "—"}<div className="text-xs text-muted-foreground">{b.email ?? ""}</div></TableCell>
                    <TableCell>{fmt(b.created_at)}<div className="text-xs text-muted-foreground">{b.estado}</div></TableCell>
                    <TableCell>{b.activo ? <Badge variant="destructive">Vigente</Badge> : <span className="text-xs">Levantado {fmt(b.lifted_at)}</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Eventos de registro</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Evento</TableHead><TableHead>Datos</TableHead><TableHead>Detalle</TableHead></TableRow></TableHeader>
            <TableBody>
              {events.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap">{fmt(e.created_at)}</TableCell>
                  <TableCell>{EVENT_LABEL[e.evento] ?? e.evento}</TableCell>
                  <TableCell className="text-xs">{[e.nombre, e.email, e.razon_social, e.rfc, e.telefono].filter(Boolean).join(" · ") || "—"}</TableCell>
                  <TableCell className="text-xs">{e.detalle ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
