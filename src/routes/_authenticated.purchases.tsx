import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Plus, Pencil, Trash2, AlertTriangle, FileText, DollarSign, ShoppingCart, TrendingUp, Package, Truck, FileSpreadsheet } from "lucide-react";
import ExcelJS from "exceljs";

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => ({ meta: [{ title: "Compras" }] }),
  component: PurchasesPage,
});

interface Purchase {
  id: string;
  department_id: string;
  material_id: string;
  supplier_id: string;
  buyer_id: string;
  cantidad: number;
  unidad: string;
  precio_total: number;
  precio_unitario: number;
  dias_abasto: number;
  costo_por_dia: number;
  factura_url: string | null;
  observaciones: string | null;
  fecha_compra: string;
  created_at: string;
}
interface Dept { id: string; nombre: string; }
interface Material { id: string; nombre: string; department_id: string; unidad_default: string; }
interface Supplier { id: string; nombre: string; apellido: string; empresa: string | null; }
interface Unit { code: string; label: string; }
interface Stats { total_mes: number; total_anio: number; num_compras: number; proveedor_top: string | null; insumo_top: string | null; }
interface PriceAnalysis { ultimo: number | null; promedio: number | null; maximo: number | null; minimo: number | null; variacion_pct: number | null; num_compras: number; }

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

function PurchasesPage() {
  const { profile } = useAuth();
  const { isAdmin, isCompras } = usePermissions();
  const canView = isAdmin || isCompras;

  const [rows, setRows] = useState<Purchase[] | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);

  const [filterDept, setFilterDept] = useState("__all");
  const [filterSupplier, setFilterSupplier] = useState("__all");
  const [filterMaterial, setFilterMaterial] = useState("__all");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  // form
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [fecha, setFecha] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [unidad, setUnidad] = useState("");
  const [precioUnitario, setPrecioUnitario] = useState("");
  const [diasAbasto, setDiasAbasto] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [facturaFile, setFacturaFile] = useState<File | null>(null);
  const [facturaUrl, setFacturaUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [analysis, setAnalysis] = useState<PriceAnalysis | null>(null);

  const load = useCallback(async () => {
    const [pR, dR, mR, uR, sR, stR] = await Promise.all([
      supabase.from("purchases").select("*").order("fecha_compra", { ascending: false }),
      supabase.from("departments").select("id,nombre").order("nombre"),
      supabase.from("materials").select("id,nombre,department_id,unidad_default").order("nombre"),
      supabase.from("units").select("code,label").order("code"),
      supabase.rpc("list_suppliers"),
      supabase.rpc("purchases_stats"),
    ]);
    if (pR.error) toast.error(pR.error.message);
    setRows((pR.data as Purchase[]) ?? []);
    setDepts((dR.data as Dept[]) ?? []);
    setMaterials((mR.data as Material[]) ?? []);
    setUnits((uR.data as Unit[]) ?? []);
    const sup = ((sR.data as { id: string; nombre: string; apellido: string; empresa: string | null }[]) ?? [])
      .map((s) => ({ id: s.id, nombre: s.nombre, apellido: s.apellido, empresa: s.empresa }));
    setSuppliers(sup);
    if (stR.data && (stR.data as Stats[])[0]) setStats((stR.data as Stats[])[0]);
  }, []);

  useEffect(() => { if (canView) load(); }, [canView, load]);

  // load price analysis when material selected in form
  useEffect(() => {
    if (!open || !materialId) { setAnalysis(null); return; }
    supabase.rpc("material_price_analysis", { _material_id: materialId }).then(({ data }) => {
      if (data && (data as PriceAnalysis[])[0]) setAnalysis((data as PriceAnalysis[])[0]);
      else setAnalysis(null);
    });
  }, [open, materialId]);

  const filteredMaterials = useMemo(
    () => departmentId ? materials.filter((m) => m.department_id === departmentId) : materials,
    [materials, departmentId]
  );

  const filtered = useMemo(() => {
    if (!rows) return null;
    return rows.filter((r) =>
      (filterDept === "__all" || r.department_id === filterDept) &&
      (filterSupplier === "__all" || r.supplier_id === filterSupplier) &&
      (filterMaterial === "__all" || r.material_id === filterMaterial) &&
      (!filterFrom || r.fecha_compra >= filterFrom) &&
      (!filterTo || r.fecha_compra <= filterTo)
    );
  }, [rows, filterDept, filterSupplier, filterMaterial, filterFrom, filterTo]);

  if (!canView) return <Navigate to="/dashboard" />;

  const matName = (id: string) => materials.find((m) => m.id === id)?.nombre ?? "—";
  const supName = (id: string) => {
    const s = suppliers.find((x) => x.id === id);
    return s ? (s.empresa || `${s.nombre} ${s.apellido}`) : "—";
  };
  const deptName = (id: string) => depts.find((d) => d.id === id)?.nombre ?? "—";

  const openNew = () => {
    setEditing(null);
    setFecha(new Date().toISOString().slice(0, 10));
    setDepartmentId(""); setMaterialId(""); setSupplierId("");
    setCantidad(""); setUnidad(""); setPrecioUnitario(""); setDiasAbasto("");
    setObservaciones(""); setFacturaFile(null); setFacturaUrl(null);
    setOpen(true);
  };
  const openEdit = (p: Purchase) => {
    setEditing(p);
    setFecha(p.fecha_compra);
    setDepartmentId(p.department_id);
    setMaterialId(p.material_id);
    setSupplierId(p.supplier_id);
    setCantidad(String(p.cantidad));
    setUnidad(p.unidad);
    setPrecioUnitario(String(p.precio_unitario));
    setDiasAbasto(String(p.dias_abasto));
    setObservaciones(p.observaciones ?? "");
    setFacturaFile(null);
    setFacturaUrl(p.factura_url);
    setOpen(true);
  };

  const onMaterialChange = (id: string) => {
    setMaterialId(id);
    const m = materials.find((x) => x.id === id);
    if (m && !unidad) setUnidad(m.unidad_default);
  };

  const totalPreview = useMemo(() => {
    const c = Number(cantidad); const p = Number(precioUnitario);
    return c > 0 && p > 0 ? c * p : null;
  }, [cantidad, precioUnitario]);

  const costoDiaPreview = useMemo(() => {
    const d = Number(diasAbasto);
    return d > 0 && totalPreview ? totalPreview / d : null;
  }, [diasAbasto, totalPreview]);

  const alertaPrecio = useMemo(() => {
    const p = Number(precioUnitario);
    if (!analysis?.promedio || !(p > 0)) return false;
    const avg = Number(analysis.promedio);
    if (avg <= 0) return false;
    return ((p - avg) / avg) * 100 > 15;
  }, [analysis, precioUnitario]);

  const save = async () => {
    if (!profile) return;
    try {
      const schema = z.object({
        fecha: z.string().min(1, "Fecha requerida"),
        departmentId: z.string().uuid("Selecciona un departamento"),
        materialId: z.string().uuid("Selecciona un insumo"),
        supplierId: z.string().uuid("Selecciona un proveedor"),
        cantidad: z.coerce.number().positive("Cantidad debe ser > 0"),
        unidad: z.string().min(1, "Selecciona una unidad"),
        precioUnitario: z.coerce.number().positive("Precio unitario debe ser > 0"),
        diasAbasto: z.coerce.number().int().positive("Días de abasto debe ser > 0"),
      });
      const v = schema.parse({ fecha, departmentId, materialId, supplierId, cantidad, unidad, precioUnitario, diasAbasto });
      setSaving(true);

      let url = facturaUrl;
      if (facturaFile) {
        const ext = facturaFile.name.split(".").pop()?.toLowerCase() ?? "bin";
        if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) throw new Error("Factura debe ser PDF, JPG o PNG");
        const path = `${profile.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const up = await supabase.storage.from("facturas").upload(path, facturaFile, { contentType: facturaFile.type, upsert: false });
        if (up.error) throw up.error;
        url = path;
      }

      const precio_total = v.cantidad * v.precioUnitario;
      const costo_por_dia = precio_total / v.diasAbasto;

      const payload = {
        department_id: v.departmentId,
        material_id: v.materialId,
        supplier_id: v.supplierId,
        cantidad: v.cantidad,
        unidad: v.unidad,
        precio_total,
        precio_unitario: v.precioUnitario,
        dias_abasto: v.diasAbasto,
        costo_por_dia,
        factura_url: url,
        observaciones: observaciones.trim() || null,
        fecha_compra: v.fecha,
      };

      const { error } = editing
        ? await supabase.from("purchases").update(payload).eq("id", editing.id)
        : await supabase.from("purchases").insert({ ...payload, buyer_id: profile.id });
      if (error) throw error;
      toast.success(editing ? "Compra actualizada" : "Compra registrada");
      setOpen(false);
      await load();
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues[0].message : err instanceof Error ? err.message : "Error";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Purchase) => {
    if (!confirm("¿Eliminar esta compra?")) return;
    const { error } = await supabase.from("purchases").delete().eq("id", p.id);
    if (error) toast.error(error.message);
    else { toast.success("Eliminada"); await load(); }
  };

  const openFactura = async (path: string) => {
    const { data, error } = await supabase.storage.from("facturas").createSignedUrl(path, 60);
    if (error || !data) { toast.error(error?.message ?? "No se pudo abrir"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const [exporting, setExporting] = useState(false);
  const exportExcel = async () => {
    if (!filtered || filtered.length === 0) {
      toast.error("No hay compras para exportar con los filtros actuales");
      return;
    }
    setExporting(true);
    try {
      const buyerIds = Array.from(new Set(filtered.map((r) => r.buyer_id).filter(Boolean)));
      const buyerMap = new Map<string, string>();
      if (buyerIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id,nombre,apellido,email")
          .in("id", buyerIds);
        (profs ?? []).forEach((p) => {
          const name = `${p.nombre ?? ""} ${p.apellido ?? ""}`.trim() || p.email || "";
          buyerMap.set(p.id, name);
        });
      }

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Compras");
      ws.columns = [
        { header: "Fecha", key: "fecha", width: 12 },
        { header: "Departamento", key: "departamento", width: 22 },
        { header: "Insumo", key: "insumo", width: 28 },
        { header: "Proveedor", key: "proveedor", width: 28 },
        { header: "Cantidad", key: "cantidad", width: 12 },
        { header: "Unidad", key: "unidad", width: 10 },
        { header: "Precio Total", key: "precio_total", width: 16 },
        { header: "Días de Abasto", key: "dias_abasto", width: 14 },
        { header: "Factura", key: "factura", width: 14 },
        { header: "Registró", key: "registro", width: 24 },
      ];
      const header = ws.getRow(1);
      header.font = { bold: true };
      header.alignment = { vertical: "middle", horizontal: "left" };
      ws.views = [{ state: "frozen", ySplit: 1 }];

      filtered.forEach((p) => {
        ws.addRow({
          fecha: p.fecha_compra ? new Date(p.fecha_compra + "T00:00:00") : null,
          departamento: deptName(p.department_id),
          insumo: matName(p.material_id),
          proveedor: supName(p.supplier_id),
          cantidad: Number(p.cantidad),
          unidad: p.unidad,
          precio_total: Number(p.precio_total),
          dias_abasto: p.dias_abasto,
          factura: p.factura_url ? "Sí" : "No",
          registro: buyerMap.get(p.buyer_id) ?? "",
        });
      });

      ws.getColumn("fecha").numFmt = "yyyy-mm-dd";
      ws.getColumn("precio_total").numFmt = '"$"#,##0.00" MXN"';
      ws.getColumn("cantidad").numFmt = "#,##0.###";

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const today = new Date().toISOString().slice(0, 10);
      const a = document.createElement("a");
      a.href = url;
      a.download = `compras_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exportadas ${filtered.length} compras`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al exportar");
    } finally {
      setExporting(false);
    }
  };

  const dashboardCards = [
    { label: "Gastado este mes", value: money(stats?.total_mes), icon: DollarSign, color: "text-primary" },
    { label: "Gastado este año", value: money(stats?.total_anio), icon: TrendingUp, color: "text-success" },
    { label: "Número de compras", value: stats?.num_compras ?? 0, icon: ShoppingCart, color: "text-chart-5" },
    { label: "Proveedor top", value: stats?.proveedor_top ?? "—", icon: Truck, color: "text-warning" },
    { label: "Insumo top", value: stats?.insumo_top ?? "—", icon: Package, color: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Compras</h1>
          <p className="text-muted-foreground">Registro y control de compras de insumos</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportExcel} disabled={exporting || !filtered || filtered.length === 0}>
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />
            {exporting ? "Exportando…" : "Exportar a Excel"}
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-1.5" /> Nueva compra</Button>
            </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editing ? "Editar compra" : "Nueva compra"}</DialogTitle></DialogHeader>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Fecha</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Departamento</Label>
                <Select value={departmentId} onValueChange={(v) => { setDepartmentId(v); setMaterialId(""); }}>
                  <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                  <SelectContent>{depts.map((d) => <SelectItem key={d.id} value={d.id}>{d.nombre}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Insumo</Label>
                <Select value={materialId} onValueChange={onMaterialChange} disabled={!departmentId}>
                  <SelectTrigger><SelectValue placeholder={departmentId ? "Selecciona…" : "Selecciona departamento"} /></SelectTrigger>
                  <SelectContent>{filteredMaterials.map((m) => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Proveedor</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                  <SelectContent>{suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.empresa || `${s.nombre} ${s.apellido}`}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Cantidad</Label><Input type="number" step="0.001" min="0" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label>Unidad</Label>
                <Select value={unidad} onValueChange={setUnidad}>
                  <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                  <SelectContent>{units.map((u) => <SelectItem key={u.code} value={u.code}>{u.label} ({u.code})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Precio unitario</Label><Input type="number" step="0.01" min="0" value={precioUnitario} onChange={(e) => setPrecioUnitario(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Días de abasto</Label><Input type="number" min="1" value={diasAbasto} onChange={(e) => setDiasAbasto(e.target.value)} /></div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Factura (PDF, JPG o PNG)</Label>
                <Input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) => setFacturaFile(e.target.files?.[0] ?? null)} />
                {facturaUrl && !facturaFile && (
                  <button type="button" onClick={() => openFactura(facturaUrl)} className="text-xs text-primary underline">
                    Ver factura actual
                  </button>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2"><Label>Observaciones</Label><Textarea rows={2} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} /></div>

              {(totalPreview || costoDiaPreview) && (
                <div className="sm:col-span-2 rounded-md border bg-muted/40 p-3 text-sm grid grid-cols-2 gap-2">
                  <div><span className="text-muted-foreground">Total: </span><span className="font-semibold">{money(totalPreview)} MXN</span></div>
                  <div><span className="text-muted-foreground">Costo por día: </span><span className="font-medium">{money(costoDiaPreview)}</span></div>
                </div>
              )}

              {analysis && analysis.num_compras > 0 && (
                <div className="sm:col-span-2 rounded-md border p-3 text-sm space-y-1">
                  <div className="font-medium mb-1">Histórico de este insumo</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div><span className="text-muted-foreground">Último: </span>{money(analysis.ultimo)}</div>
                    <div><span className="text-muted-foreground">Promedio: </span>{money(analysis.promedio)}</div>
                    <div><span className="text-muted-foreground">Máximo: </span>{money(analysis.maximo)}</div>
                    <div><span className="text-muted-foreground">Mínimo: </span>{money(analysis.minimo)}</div>
                  </div>
                </div>
              )}

              {alertaPrecio && (
                <Alert variant="destructive" className="sm:col-span-2">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Alerta de precio</AlertTitle>
                  <AlertDescription>Posible incremento fuera de rango detectado (más de 15% sobre el promedio histórico).</AlertDescription>
                </Alert>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
            </DialogFooter>
          </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {dashboardCards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
              <c.icon className={`h-4 w-4 ${c.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold truncate" title={String(c.value)}>{c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Filtros</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5"><Label className="text-xs">Desde</Label><Input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} /></div>
            <div className="space-y-1.5"><Label className="text-xs">Hasta</Label><Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label className="text-xs">Departamento</Label>
              <Select value={filterDept} onValueChange={setFilterDept}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Todos</SelectItem>
                  {depts.map((d) => <SelectItem key={d.id} value={d.id}>{d.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Proveedor</Label>
              <Select value={filterSupplier} onValueChange={setFilterSupplier}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Todos</SelectItem>
                  {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.empresa || `${s.nombre} ${s.apellido}`}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Insumo</Label>
              <Select value={filterMaterial} onValueChange={setFilterMaterial}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Todos</SelectItem>
                  {materials.map((m) => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Historial de compras</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Insumo</TableHead>
                  <TableHead className="hidden md:table-cell">Proveedor</TableHead>
                  <TableHead className="hidden sm:table-cell">Depto.</TableHead>
                  <TableHead className="text-right">Cantidad</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">P. unitario</TableHead>
                  <TableHead>Factura</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                {filtered?.length === 0 && <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Sin compras</TableCell></TableRow>}
                {filtered?.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="whitespace-nowrap">{p.fecha_compra}</TableCell>
                    <TableCell className="font-medium">{matName(p.material_id)}</TableCell>
                    <TableCell className="hidden md:table-cell">{supName(p.supplier_id)}</TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">{deptName(p.department_id)}</TableCell>
                    <TableCell className="text-right">{p.cantidad} {p.unidad}</TableCell>
                    <TableCell className="text-right font-medium">{money(p.precio_total)}</TableCell>
                    <TableCell className="text-right hidden sm:table-cell">{money(p.precio_unitario)}</TableCell>
                    <TableCell>
                      {p.factura_url ? (
                        <Button size="icon" variant="ghost" onClick={() => openFactura(p.factura_url!)}>
                          <FileText className="h-4 w-4" />
                        </Button>
                      ) : <span className="text-muted-foreground text-xs">—</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                        {isAdmin && <Button size="icon" variant="ghost" onClick={() => remove(p)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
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
