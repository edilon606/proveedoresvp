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

export const Route = createFileRoute("/_authenticated/categories")({
  head: () => pageHead("Categorías de proveedores — Compras", "Categorías del catálogo de proveedores."),
  component: CategoriesPage,
});

interface Category { id: string; nombre: string; descripcion: string | null; activo: boolean; }

function CategoriesPage() {
  const { canViewCatalogs, canCreate, canEdit, canDelete } = usePermissions();
  const [rows, setRows] = useState<Category[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [activo, setActivo] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("supplier_categories").select("*").order("nombre");
    if (error) toast.error(error.message);
    setRows((data as Category[]) ?? []);
  }, []);

  useEffect(() => { if (canViewCatalogs) load(); }, [canViewCatalogs, load]);
  if (!canViewCatalogs) return <Navigate to="/dashboard" />;

  const openNew = () => { setEditing(null); setNombre(""); setDescripcion(""); setActivo(true); setOpen(true); };
  const openEdit = (c: Category) => { setEditing(c); setNombre(c.nombre); setDescripcion(c.descripcion ?? ""); setActivo(c.activo); setOpen(true); };

  const save = async () => {
    try {
      z.object({ nombre: z.string().trim().min(1, "Nombre requerido").max(80) }).parse({ nombre });
      setSaving(true);
      const payload = { nombre: nombre.trim(), descripcion: descripcion.trim() || null, activo };
      const { error } = editing
        ? await supabase.from("supplier_categories").update(payload).eq("id", editing.id)
        : await supabase.from("supplier_categories").insert(payload);
      if (error) throw error;
      toast.success(editing ? "Categoría actualizada" : "Categoría creada");
      setOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error");
    } finally { setSaving(false); }
  };

  const remove = async (c: Category) => {
    if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return;
    const { error } = await supabase.from("supplier_categories").delete().eq("id", c.id);
    if (error) toast.error(error.message);
    else { toast.success("Eliminada"); await load(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Categorías</h1>
          <p className="text-muted-foreground">Catálogo de categorías de proveedores</p>
        </div>
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button onClick={openNew}><Plus className="h-4 w-4 mr-1.5" /> Nueva</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing ? "Editar categoría" : "Nueva categoría"}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5"><Label>Nombre</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Descripción</Label><Textarea rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></div>
                <div className="flex items-center justify-between"><Label>Activa</Label><Switch checked={activo} onCheckedChange={setActivo} /></div>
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
              {rows?.length === 0 && <TableRow><TableCell colSpan={4} className="text-center py-6 text-muted-foreground">Sin categorías</TableCell></TableRow>}
              {rows?.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.nombre}</TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">{c.descripcion ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={c.activo ? "bg-success/15 text-success border-success/40" : "bg-muted text-muted-foreground"}>
                      {c.activo ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {canEdit && <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>}
                      {canDelete && <Button size="icon" variant="ghost" onClick={() => remove(c)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
