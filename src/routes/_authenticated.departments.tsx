import { pageHead } from "@/lib/page-head";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/departments")({
  head: () => pageHead("Departamentos — Compras", "Catálogo de departamentos y su estado de actividad."),
  component: DepartmentsPage,
});

interface Department {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  created_at: string;
}

function DepartmentsPage() {
  const { canViewCatalogs, canCreateCatalogEntries, canEdit, canDelete } = usePermissions();
  const [rows, setRows] = useState<Department[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("departments").select("*").order("nombre");
    if (error) toast.error(error.message);
    else setRows((data as Department[]) ?? []);
  }, []);

  useEffect(() => { if (canViewCatalogs) load(); }, [canViewCatalogs, load]);

  if (!canViewCatalogs) return <Navigate to="/dashboard" />;

  const openNew = () => {
    if (!canCreateCatalogEntries) return;
    setEditing(null); setNombre(""); setDescripcion(""); setActivo(true); setOpen(true);
  };
  const openEdit = (d: Department) => {
    setEditing(d); setNombre(d.nombre); setDescripcion(d.descripcion ?? ""); setActivo(d.activo); setOpen(true);
  };

  const save = async () => {
    if (!editing && !canCreateCatalogEntries) {
      toast.error("Solo Administrador puede crear departamentos.");
      return;
    }
    try {
      z.object({ nombre: z.string().trim().min(1, "Nombre requerido").max(80) }).parse({ nombre });
      setSaving(true);
      const payload = { nombre: nombre.trim(), descripcion: descripcion.trim() || null, activo };
      const { error } = editing
        ? await supabase.from("departments").update(payload).eq("id", editing.id)
        : await supabase.from("departments").insert(payload);
      if (error) throw error;
      toast.success(editing ? "Departamento actualizado" : "Departamento creado");
      setOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (d: Department) => {
    if (!confirm(`¿Eliminar el departamento "${d.nombre}"?`)) return;
    const { error } = await supabase.from("departments").delete().eq("id", d.id);
    if (error) toast.error(error.message);
    else { toast.success("Eliminado"); await load(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Departamentos</h1>
          <p className="text-muted-foreground">Catálogo de departamentos</p>
        </div>
        {(canCreateCatalogEntries || canEdit) && (
          <Dialog open={open} onOpenChange={setOpen}>
            {canCreateCatalogEntries && <DialogTrigger asChild>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-1.5" /> Nuevo</Button>
            </DialogTrigger>}
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Editar departamento" : "Nuevo departamento"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5"><Label>Nombre</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Descripción</Label><Textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={3} /></div>
                <div className="flex items-center justify-between"><Label>Activo</Label><Switch checked={activo} onCheckedChange={setActivo} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardHeader><CardTitle>Listado</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead className="hidden sm:table-cell">Descripción</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                {rows?.length === 0 && <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">Sin departamentos</TableCell></TableRow>}
                {rows?.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.nombre}</TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">{d.descripcion ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={d.activo ? "bg-success/15 text-success border-success/40" : "bg-muted text-muted-foreground"}>
                        {d.activo ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit && <Button size="icon" variant="ghost" onClick={() => openEdit(d)}><Pencil className="h-4 w-4" /></Button>}
                        {canDelete && <Button size="icon" variant="ghost" onClick={() => remove(d)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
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
