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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/materials")({
  head: () => pageHead("Insumos — Compras", "Catálogo de insumos, unidades y departamentos."),
  component: MaterialsPage,
});

interface Material {
  id: string;
  department_id: string;
  nombre: string;
  unidad_default: string;
  descripcion: string | null;
  activo: boolean;
}
interface Dept { id: string; nombre: string; }
interface Unit { code: string; label: string; }

function MaterialsPage() {
  const { canViewCatalogs, canCreateCatalogEntries, canEdit, canDelete } = usePermissions();
  const [rows, setRows] = useState<Material[] | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const [nombre, setNombre] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [unidad, setUnidad] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterDept, setFilterDept] = useState<string>("__all");

  const load = useCallback(async () => {
    const [{ data: mat, error: e1 }, { data: dep, error: e2 }, { data: un, error: e3 }] = await Promise.all([
      supabase.from("materials").select("*").order("nombre"),
      supabase.from("departments").select("id,nombre").order("nombre"),
      supabase.from("units").select("code,label").order("code"),
    ]);
    if (e1) toast.error(e1.message);
    if (e2) toast.error(e2.message);
    if (e3) toast.error(e3.message);
    setRows((mat as Material[]) ?? []);
    setDepts((dep as Dept[]) ?? []);
    setUnits((un as Unit[]) ?? []);
  }, []);

  useEffect(() => { if (canViewCatalogs) load(); }, [canViewCatalogs, load]);

  if (!canViewCatalogs) return <Navigate to="/dashboard" />;

  const deptName = (id: string) => depts.find((d) => d.id === id)?.nombre ?? "—";
  const filtered = filterDept === "__all" ? rows : rows?.filter((m) => m.department_id === filterDept);

  const openNew = () => {
    if (!canCreateCatalogEntries) return;
    setEditing(null); setNombre(""); setDepartmentId(""); setUnidad(""); setDescripcion(""); setActivo(true); setOpen(true);
  };
  const openEdit = (m: Material) => {
    setEditing(m); setNombre(m.nombre); setDepartmentId(m.department_id); setUnidad(m.unidad_default); setDescripcion(m.descripcion ?? ""); setActivo(m.activo); setOpen(true);
  };

  const save = async () => {
    if (!editing && !canCreateCatalogEntries) {
      toast.error("Solo Administrador puede crear insumos.");
      return;
    }
    try {
      z.object({
        nombre: z.string().trim().min(1, "Nombre requerido").max(120),
        departmentId: z.string().uuid("Selecciona un departamento"),
        unidad: z.string().min(1, "Selecciona una unidad"),
      }).parse({ nombre, departmentId, unidad });
      setSaving(true);
      const payload = {
        nombre: nombre.trim(),
        department_id: departmentId,
        unidad_default: unidad,
        descripcion: descripcion.trim() || null,
        activo,
      };
      const { error } = editing
        ? await supabase.from("materials").update(payload).eq("id", editing.id)
        : await supabase.from("materials").insert(payload);
      if (error) throw error;
      toast.success(editing ? "Insumo actualizado" : "Insumo creado");
      setOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (m: Material) => {
    if (!confirm(`¿Eliminar el insumo "${m.nombre}"?`)) return;
    const { error } = await supabase.from("materials").delete().eq("id", m.id);
    if (error) toast.error(error.message);
    else { toast.success("Eliminado"); await load(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Insumos</h1>
          <p className="text-muted-foreground">Catálogo de insumos por departamento</p>
        </div>
        <div className="flex gap-2 items-center">
          <Select value={filterDept} onValueChange={setFilterDept}>
            <SelectTrigger className="w-[200px]"><SelectValue placeholder="Filtrar departamento" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos los departamentos</SelectItem>
              {depts.map((d) => <SelectItem key={d.id} value={d.id}>{d.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
          {(canCreateCatalogEntries || canEdit) && (
            <Dialog open={open} onOpenChange={setOpen}>
              {canCreateCatalogEntries && <DialogTrigger asChild><Button onClick={openNew}><Plus className="h-4 w-4 mr-1.5" /> Nuevo</Button></DialogTrigger>}
              <DialogContent>
                <DialogHeader><DialogTitle>{editing ? "Editar insumo" : "Nuevo insumo"}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div className="space-y-1.5"><Label>Nombre</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
                  <div className="space-y-1.5">
                    <Label>Departamento</Label>
                    <Select value={departmentId} onValueChange={setDepartmentId}>
                      <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                      <SelectContent>{depts.map((d) => <SelectItem key={d.id} value={d.id}>{d.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Unidad predeterminada</Label>
                    <Select value={unidad} onValueChange={setUnidad}>
                      <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                      <SelectContent>{units.map((u) => <SelectItem key={u.code} value={u.code}>{u.label} ({u.code})</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Descripción</Label><Textarea rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></div>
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
      </div>

      <Card>
        <CardHeader><CardTitle>Listado</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead className="hidden sm:table-cell">Departamento</TableHead>
                  <TableHead>Unidad</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                {filtered?.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">Sin insumos</TableCell></TableRow>}
                {filtered?.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.nombre}</TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">{deptName(m.department_id)}</TableCell>
                    <TableCell>{m.unidad_default}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={m.activo ? "bg-success/15 text-success border-success/40" : "bg-muted text-muted-foreground"}>
                        {m.activo ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit && <Button size="icon" variant="ghost" onClick={() => openEdit(m)}><Pencil className="h-4 w-4" /></Button>}
                        {canDelete && <Button size="icon" variant="ghost" onClick={() => remove(m)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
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
