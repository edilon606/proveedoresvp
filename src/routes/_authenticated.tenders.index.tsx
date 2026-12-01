import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Eye, Gavel, Trash2, X, ArrowUp, ArrowDown } from "lucide-react";
import { REQ_TYPE_LABEL, type RequirementType } from "@/lib/tender-requirements";

export const Route = createFileRoute("/_authenticated/tenders/")({
  head: () => pageHead("Licitaciones — Compras", "Licitaciones y comparación de propuestas de proveedores."),
  component: TendersPage,
});

interface Tender {
  id: string; material_id: string; category_id: string;
  cantidad: number; unidad: string; fecha_limite: string;
  comentarios: string | null; estado: "abierta" | "cerrada" | "adjudicada";
  created_at: string;
}
interface Material { id: string; nombre: string; category_id: string | null; unidad_default: string; }
interface Category { id: string; nombre: string; }
interface Unit { code: string; label: string; }

interface ReqDraft {
  nombre: string;
  tipo: RequirementType;
  valor_esperado: string;
  obligatorio: boolean;
  opcionesText: string;
}

const emptyReq = (): ReqDraft => ({ nombre: "", tipo: "texto", valor_esperado: "", obligatorio: true, opcionesText: "" });

function TendersPage() {
  const { profile } = useAuth();
  const { isAdmin, isCompras, isProveedor } = usePermissions();
  const canManage = isAdmin || isCompras;
  const navigate = useNavigate();

  const [rows, setRows] = useState<Tender[] | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [filterEstado, setFilterEstado] = useState<string>("__all");

  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [unidad, setUnidad] = useState("");
  const [fechaLimite, setFechaLimite] = useState("");
  const [comentarios, setComentarios] = useState("");
  const [reqs, setReqs] = useState<ReqDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [tR, mR, cR, uR] = await Promise.all([
      supabase.from("tenders").select("*").order("created_at", { ascending: false }),
      supabase.from("materials").select("id,nombre,category_id,unidad_default").order("nombre"),
      supabase.from("supplier_categories").select("id,nombre").eq("activo", true).order("nombre"),
      supabase.from("units").select("code,label").order("code"),
    ]);
    if (tR.error) toast.error(tR.error.message);
    setRows((tR.data as Tender[]) ?? []);
    setMaterials((mR.data as Material[]) ?? []);
    setCategories((cR.data as Category[]) ?? []);
    setUnits((uR.data as Unit[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const matName = (id: string) => materials.find((m) => m.id === id)?.nombre ?? "—";
  const catName = (id: string) => categories.find((c) => c.id === id)?.nombre ?? "—";

  const onMaterialChange = (id: string) => {
    setMaterialId(id);
    const m = materials.find((x) => x.id === id);
    if (m) {
      if (m.category_id && !categoryId) setCategoryId(m.category_id);
      if (!unidad) setUnidad(m.unidad_default);
    }
  };

  const updateReq = (i: number, patch: Partial<ReqDraft>) =>
    setReqs((p) => p.map((r, j) => j === i ? { ...r, ...patch } : r));

  const create = async () => {
    if (!profile) return;
    try {
      const v = z.object({
        materialId: z.string().uuid("Selecciona un insumo"),
        categoryId: z.string().uuid("Selecciona una categoría"),
        cantidad: z.coerce.number().positive("Cantidad debe ser > 0"),
        unidad: z.string().min(1, "Selecciona una unidad"),
        fechaLimite: z.string().min(1, "Fecha límite requerida"),
      }).parse({ materialId, categoryId, cantidad, unidad, fechaLimite });

      const cleanReqs = reqs
        .map((r) => ({ ...r, nombre: r.nombre.trim(), valor_esperado: r.valor_esperado.trim(), opcionesText: r.opcionesText.trim() }))
        .filter((r) => r.nombre.length > 0);
      for (const r of cleanReqs) {
        if (r.tipo === "lista") {
          const opts = r.opcionesText.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean);
          if (opts.length === 0) throw new Error(`Requisito "${r.nombre}": agrega al menos una opción de lista`);
        }
      }

      setSaving(true);
      const { data, error } = await supabase.from("tenders").insert({
        material_id: v.materialId, category_id: v.categoryId,
        cantidad: v.cantidad, unidad: v.unidad, fecha_limite: v.fechaLimite,
        comentarios: comentarios.trim() || null,
        created_by: profile.id,
      }).select("id").single();
      if (error) throw error;

      if (cleanReqs.length > 0) {
        const rowsIns = cleanReqs.map((r, i) => ({
          tender_id: data!.id,
          nombre: r.nombre,
          requisito: r.nombre,
          tipo: r.tipo,
          valor_esperado: r.valor_esperado || null,
          opciones: r.tipo === "lista"
            ? r.opcionesText.split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean)
            : null,
          obligatorio: r.obligatorio,
          orden: i + 1,
        }));
        const { error: rErr } = await supabase.from("tender_requirements").insert(rowsIns);
        if (rErr) throw rErr;
      }
      await supabase.from("tender_history").insert({ tender_id: data!.id, evento: "creada", actor_id: profile.id });
      toast.success("Licitación creada");
      setOpen(false);
      setMaterialId(""); setCategoryId(""); setCantidad(""); setUnidad(""); setFechaLimite(""); setComentarios(""); setReqs([]);
      await load();
    } catch (err) {
      toast.error(err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error");
    } finally { setSaving(false); }
  };

  const deleteTender = async (tid: string) => {
    setDeletingId(tid);
    const { error } = await supabase.rpc("delete_tender", { _tender_id: tid });
    setDeletingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Licitación eliminada");
    setRows((prev) => prev?.filter((r) => r.id !== tid) ?? prev);
  };

  const filtered = rows?.filter((r) => filterEstado === "__all" || r.estado === filterEstado);

  const badgeFor = (e: Tender["estado"]) => {
    const cls = e === "abierta" ? "bg-success/15 text-success border-success/40"
      : e === "adjudicada" ? "bg-primary/15 text-primary border-primary/40"
      : "bg-muted text-muted-foreground";
    return <Badge variant="outline" className={cls}>{e}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2"><Gavel className="h-7 w-7" /> Licitaciones</h1>
          <p className="text-muted-foreground">
            {isProveedor ? "Licitaciones disponibles para tus categorías" : "Crea licitaciones y compara cotizaciones"}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <Select value={filterEstado} onValueChange={setFilterEstado}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">Todos los estados</SelectItem>
              <SelectItem value="abierta">Abiertas</SelectItem>
              <SelectItem value="cerrada">Cerradas</SelectItem>
              <SelectItem value="adjudicada">Adjudicadas</SelectItem>
            </SelectContent>
          </Select>
          {canManage && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1.5" /> Nueva</Button></DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>Nueva licitación</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Insumo</Label>
                    <Select value={materialId} onValueChange={onMaterialChange}>
                      <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                      <SelectContent>{materials.map((m) => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Categoría</Label>
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                      <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Cantidad</Label><Input type="number" step="0.001" min="0" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
                    <div className="space-y-1.5">
                      <Label>Unidad</Label>
                      <Select value={unidad} onValueChange={setUnidad}>
                        <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                        <SelectContent>{units.map((u) => <SelectItem key={u.code} value={u.code}>{u.label} ({u.code})</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5"><Label>Fecha límite</Label><Input type="date" value={fechaLimite} onChange={(e) => setFechaLimite(e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Comentarios</Label><Textarea rows={2} value={comentarios} onChange={(e) => setComentarios(e.target.value)} /></div>

                  <div className="space-y-2 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <Label>Requisitos ({reqs.length})</Label>
                      <Button type="button" size="sm" variant="outline" onClick={() => setReqs((p) => [...p, emptyReq()])}>
                        <Plus className="h-4 w-4 mr-1.5" /> Agregar requisito
                      </Button>
                    </div>
                    {reqs.length === 0 && <p className="text-xs text-muted-foreground">Opcional. Define nombre, tipo y valor esperado. Cada requisito se mostrará al proveedor con el campo apropiado.</p>}
                    {reqs.map((r, i) => (
                      <div key={i} className="border rounded-md p-3 space-y-2 bg-muted/30">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground w-6">{i + 1}.</span>
                          <Input placeholder="Nombre (ej. Espesor)" value={r.nombre} onChange={(e) => updateReq(i, { nombre: e.target.value })} />
                          <Button type="button" variant="ghost" size="icon" disabled={i === 0} onClick={() => setReqs((p) => { const n=[...p]; [n[i-1],n[i]]=[n[i],n[i-1]]; return n; })}><ArrowUp className="h-4 w-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" disabled={i === reqs.length - 1} onClick={() => setReqs((p) => { const n=[...p]; [n[i+1],n[i]]=[n[i],n[i+1]]; return n; })}><ArrowDown className="h-4 w-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" onClick={() => setReqs((p) => p.filter((_, j) => j !== i))}><X className="h-4 w-4 text-destructive" /></Button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pl-8">
                          <div className="space-y-1">
                            <Label className="text-xs">Tipo</Label>
                            <Select value={r.tipo} onValueChange={(v) => updateReq(i, { tipo: v as RequirementType })}>
                              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {(Object.keys(REQ_TYPE_LABEL) as RequirementType[]).map((t) => (
                                  <SelectItem key={t} value={t}>{REQ_TYPE_LABEL[t]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Valor esperado (opcional)</Label>
                            <Input className="h-8" placeholder="ej. 23 micras" value={r.valor_esperado} onChange={(e) => updateReq(i, { valor_esperado: e.target.value })} disabled={r.tipo === "archivo" || r.tipo === "booleano"} />
                          </div>
                          {r.tipo === "lista" && (
                            <div className="col-span-2 space-y-1">
                              <Label className="text-xs">Opciones (una por línea o separadas por coma)</Label>
                              <Textarea rows={2} placeholder={"Transparente\nNegro"} value={r.opcionesText} onChange={(e) => updateReq(i, { opcionesText: e.target.value })} />
                            </div>
                          )}
                          <div className="col-span-2 flex items-center gap-2">
                            <Checkbox id={`obl-${i}`} checked={r.obligatorio} onCheckedChange={(v) => updateReq(i, { obligatorio: !!v })} />
                            <Label htmlFor={`obl-${i}`} className="text-xs cursor-pointer">Obligatorio</Label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button onClick={create} disabled={saving}>{saving ? "Guardando…" : "Crear"}</Button>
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
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden sm:table-cell">Categoría</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead className="hidden sm:table-cell">Fecha límite</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                {filtered?.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-6 text-muted-foreground">Sin licitaciones</TableCell></TableRow>}
                {filtered?.map((t) => (
                  <TableRow
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    className="cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 outline-none"
                    onClick={() => navigate({ to: "/tenders/$id", params: { id: t.id } })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate({ to: "/tenders/$id", params: { id: t.id } });
                      }
                    }}
                  >
                    <TableCell className="font-medium">{matName(t.material_id)}</TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">{catName(t.category_id)}</TableCell>
                    <TableCell>{Number(t.cantidad)} {t.unidad}</TableCell>
                    <TableCell className="hidden sm:table-cell">{t.fecha_limite}</TableCell>
                    <TableCell>{badgeFor(t.estado)}</TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" asChild>
                          <Link to="/tenders/$id" params={{ id: t.id }}>
                            <Eye className="h-4 w-4 mr-1.5" /> Ver
                          </Link>
                        </Button>

                        {isAdmin && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button size="sm" variant="ghost" disabled={deletingId === t.id}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Estás seguro de eliminar esta licitación?</AlertDialogTitle>
                                <AlertDialogDescription>Se eliminarán también todas las cotizaciones y requisitos asociados. Esta acción no se puede deshacer.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteTender(t.id)}>Eliminar</AlertDialogAction>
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
