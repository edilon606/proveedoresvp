import { pageHead } from "@/lib/page-head";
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
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Plus, Pencil, Trash2, AlertTriangle, FileText, DollarSign, ShoppingCart, TrendingUp, Package, Truck, FileDown, PackageCheck, History as HistoryIcon, ClipboardCheck, Star } from "lucide-react";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => pageHead("Pedidos — Compras", "Pedidos, entregas y facturas de compras."),
  component: PurchasesPage,
});

type EstadoPedido = "pendiente_entrega" | "reprogramado" | "entregado" | "facturado";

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
  estado_pedido: EstadoPedido;
  fecha_entrega_comprometida: string | null;
  fecha_entrega_original: string | null;
  fecha_entrega_real: string | null;
  received_by: string | null;
  received_at: string | null;
  factura_uploaded_at: string | null;
  factura_uploaded_by: string | null;
}
interface Reschedule {
  id: string; purchase_id: string; fecha_anterior: string; fecha_nueva: string;
  motivo: string; motivo_detalle: string | null; created_by: string; created_at: string;
}
interface Dept { id: string; nombre: string; }
interface Material { id: string; nombre: string; department_id: string; unidad_default: string; }
interface Supplier { id: string; nombre: string; apellido: string; empresa: string | null; estado: string | null; }
interface Unit { code: string; label: string; }
interface Stats { total_mes: number; total_anio: number; num_compras: number; proveedor_top: string | null; insumo_top: string | null; }
interface PriceAnalysis { ultimo: number | null; promedio: number | null; maximo: number | null; minimo: number | null; variacion_pct: number | null; num_compras: number; }

const money = (n: number | null | undefined) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n ?? 0));

const ESTADO_LABEL: Record<EstadoPedido, string> = {
  pendiente_entrega: "Pendiente de entrega",
  reprogramado: "Reprogramado",
  entregado: "Entregado",
  facturado: "Facturado",
};

const estadoBadge = (e: EstadoPedido) => {
  const cls =
    e === "facturado" ? "bg-success/15 text-success border-success/40" :
    e === "entregado" ? "bg-primary/15 text-primary border-primary/40" :
    e === "reprogramado" ? "bg-warning/15 text-warning border-warning/40" :
    "bg-muted text-muted-foreground border-border";
  return <Badge variant="outline" className={cls}>{ESTADO_LABEL[e]}</Badge>;
};

const MOTIVOS_RETRASO = [
  "Problema de producción",
  "Falta de materia prima",
  "Retraso logístico",
  "Otro",
];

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
  const [filterEstado, setFilterEstado] = useState<"__all" | EstadoPedido>("__all");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");

  // create/edit form
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [fecha, setFecha] = useState("");
  const [fechaEntrega, setFechaEntrega] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [unidad, setUnidad] = useState("");
  const [precioUnitario, setPrecioUnitario] = useState("");
  const [diasAbasto, setDiasAbasto] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [saving, setSaving] = useState(false);
  const [analysis, setAnalysis] = useState<PriceAnalysis | null>(null);

  // reception dialog
  const [recepcionPedido, setRecepcionPedido] = useState<Purchase | null>(null);
  const [recepcionRespuesta, setRecepcionRespuesta] = useState<"si" | "no" | "">("");
  const [nuevaFecha, setNuevaFecha] = useState("");
  const [motivoRetraso, setMotivoRetraso] = useState("");
  const [motivoDetalle, setMotivoDetalle] = useState("");
  const [recepcionBusy, setRecepcionBusy] = useState(false);

  // invoice dialog (after entregado)
  const [facturaPedido, setFacturaPedido] = useState<Purchase | null>(null);
  const [facturaFile, setFacturaFile] = useState<File | null>(null);
  const [facturaBusy, setFacturaBusy] = useState(false);

  // history dialog
  const [historyPedido, setHistoryPedido] = useState<Purchase | null>(null);
  const [historyItems, setHistoryItems] = useState<Reschedule[]>([]);
  const [userNames, setUserNames] = useState<Record<string, string>>({});

  // evaluation dialog
  const [evaluatedIds, setEvaluatedIds] = useState<Set<string>>(new Set());
  const [evalPedido, setEvalPedido] = useState<Purchase | null>(null);
  const [evalRating, setEvalRating] = useState(0);
  const [evalComentario, setEvalComentario] = useState("");
  const [evalBusy, setEvalBusy] = useState(false);

  const load = useCallback(async () => {
    const [pR, dR, mR, uR, sR, stR, evR] = await Promise.all([
      supabase.from("purchases").select("*").order("fecha_compra", { ascending: false }),
      supabase.from("departments").select("id,nombre").order("nombre"),
      supabase.from("materials").select("id,nombre,department_id,unidad_default").order("nombre"),
      supabase.from("units").select("code,label").order("code"),
      supabase.rpc("list_suppliers"),
      supabase.rpc("purchases_stats"),
      supabase.from("purchase_evaluations").select("purchase_id"),
    ]);
    if (pR.error) toast.error(pR.error.message);
    setRows((pR.data as Purchase[]) ?? []);
    setDepts((dR.data as Dept[]) ?? []);
    setMaterials((mR.data as Material[]) ?? []);
    setUnits((uR.data as Unit[]) ?? []);
    const sup = ((sR.data as { id: string; nombre: string; apellido: string; empresa: string | null; estado: string | null }[]) ?? [])
      .map((s) => ({ id: s.id, nombre: s.nombre, apellido: s.apellido, empresa: s.empresa, estado: s.estado }));
    setSuppliers(sup);
    if (stR.data && (stR.data as Stats[])[0]) setStats((stR.data as Stats[])[0]);
    setEvaluatedIds(new Set(((evR.data as { purchase_id: string }[]) ?? []).map((e) => e.purchase_id)));
  }, []);

  useEffect(() => { if (canView) load(); }, [canView, load]);

  useEffect(() => {
    if (!open || !materialId) { setAnalysis(null); return; }
    supabase.rpc("material_price_analysis", { _material_id: materialId }).then(({ data }) => {
      if (data && (data as PriceAnalysis[])[0]) setAnalysis((data as PriceAnalysis[])[0]);
      else setAnalysis(null);
    });
  }, [open, materialId]);

  const approvedSuppliers = useMemo(
    () => suppliers.filter((s) => s.estado === "aprobado"),
    [suppliers]
  );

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
      (filterEstado === "__all" || r.estado_pedido === filterEstado) &&
      (!filterFrom || r.fecha_compra >= filterFrom) &&
      (!filterTo || r.fecha_compra <= filterTo)
    );
  }, [rows, filterDept, filterSupplier, filterMaterial, filterEstado, filterFrom, filterTo]);

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const pendientesRecepcion = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) =>
      (r.estado_pedido === "pendiente_entrega" || r.estado_pedido === "reprogramado") &&
      r.fecha_entrega_comprometida != null && r.fecha_entrega_comprometida <= today
    );
  }, [rows, today]);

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
    setFechaEntrega("");
    setDepartmentId(""); setMaterialId(""); setSupplierId("");
    setCantidad(""); setUnidad(""); setPrecioUnitario(""); setDiasAbasto("");
    setObservaciones("");
    setOpen(true);
  };
  const openEdit = (p: Purchase) => {
    setEditing(p);
    setFecha(p.fecha_compra);
    setFechaEntrega(p.fecha_entrega_comprometida ?? "");
    setDepartmentId(p.department_id);
    setMaterialId(p.material_id);
    setSupplierId(p.supplier_id);
    setCantidad(String(p.cantidad));
    setUnidad(p.unidad);
    setPrecioUnitario(String(p.precio_unitario));
    setDiasAbasto(String(p.dias_abasto));
    setObservaciones(p.observaciones ?? "");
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
        fecha: z.string().min(1, "Fecha del pedido requerida"),
        fechaEntrega: z.string().min(1, "Fecha comprometida de entrega requerida"),
        departmentId: z.string().uuid("Selecciona un departamento"),
        materialId: z.string().uuid("Selecciona un producto"),
        supplierId: z.string().uuid("Selecciona un proveedor"),
        cantidad: z.coerce.number().positive("Cantidad debe ser > 0"),
        unidad: z.string().min(1, "Selecciona una unidad"),
        precioUnitario: z.coerce.number().positive("Precio unitario debe ser > 0"),
        diasAbasto: z.coerce.number().int().positive("Días de abasto debe ser > 0"),
      });
      const v = schema.parse({ fecha, fechaEntrega, departmentId, materialId, supplierId, cantidad, unidad, precioUnitario, diasAbasto });
      if (v.fechaEntrega < v.fecha) throw new Error("La fecha de entrega no puede ser anterior a la fecha del pedido");

      // Client-side check: supplier must be aprobado
      const sup = suppliers.find((s) => s.id === v.supplierId);
      if (!editing && sup?.estado !== "aprobado") {
        throw new Error("Solo se pueden generar pedidos para proveedores con estado Aprobado.");
      }

      setSaving(true);
      const precio_total = v.cantidad * v.precioUnitario;
      const costo_por_dia = precio_total / v.diasAbasto;

      if (editing) {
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
          observaciones: observaciones.trim() || null,
          fecha_compra: v.fecha,
          fecha_entrega_comprometida: v.fechaEntrega,
        };
        const { error } = await supabase.from("purchases").update(payload).eq("id", editing.id);
        if (error) throw error;
        toast.success("Pedido actualizado");
      } else {
        const payload = {
          department_id: v.departmentId,
          material_id: v.materialId,
          supplier_id: v.supplierId,
          buyer_id: profile.id,
          cantidad: v.cantidad,
          unidad: v.unidad,
          precio_total,
          precio_unitario: v.precioUnitario,
          dias_abasto: v.diasAbasto,
          costo_por_dia,
          observaciones: observaciones.trim() || null,
          fecha_compra: v.fecha,
          fecha_entrega_comprometida: v.fechaEntrega,
          fecha_entrega_original: v.fechaEntrega,
          estado_pedido: "pendiente_entrega" as const,
          factura_url: null,
        };
        const { error } = await supabase.from("purchases").insert(payload);
        if (error) {
          if (error.message.includes("BLOQUEO_PEDIDO_PENDIENTE")) {
            throw new Error("Existe un pedido anterior de este producto con este proveedor que aún no tiene factura registrada. Debes completar ese proceso antes de generar un nuevo pedido.");
          }
          throw error;
        }
        toast.success("Pedido registrado — pendiente de entrega");
      }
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
    if (!confirm("¿Eliminar este pedido? Esta acción no se puede deshacer.")) return;
    const { error } = await supabase.from("purchases").delete().eq("id", p.id);
    if (error) toast.error(error.message);
    else { toast.success("Pedido eliminado"); await load(); }
  };

  const openFactura = async (path: string) => {
    const { data, error } = await supabase.storage.from("facturas").createSignedUrl(path, 60);
    if (error || !data) { toast.error(error?.message ?? "No se pudo abrir"); return; }
    window.open(data.signedUrl, "_blank");
  };

  // Reception flow
  const openRecepcion = (p: Purchase) => {
    setRecepcionPedido(p);
    setRecepcionRespuesta("");
    setNuevaFecha("");
    setMotivoRetraso("");
    setMotivoDetalle("");
  };

  const submitRecepcion = async () => {
    if (!recepcionPedido || !profile) return;
    if (!recepcionRespuesta) { toast.error("Selecciona una opción"); return; }
    setRecepcionBusy(true);
    try {
      if (recepcionRespuesta === "no") {
        if (!nuevaFecha) throw new Error("Debes indicar la nueva fecha comprometida");
        if (!motivoRetraso) throw new Error("Debes seleccionar el motivo del retraso");
        if (recepcionPedido.fecha_entrega_comprometida && nuevaFecha <= recepcionPedido.fecha_entrega_comprometida) {
          throw new Error("La nueva fecha debe ser posterior a la fecha comprometida actual");
        }
        const { error } = await supabase.rpc("reschedule_pedido", {
          _purchase_id: recepcionPedido.id,
          _fecha_nueva: nuevaFecha,
          _motivo: motivoRetraso,
          _motivo_detalle: motivoDetalle.trim() || undefined,
        });
        if (error) throw error;
        toast.success("Pedido reprogramado");
        setRecepcionPedido(null);
        await load();
      } else {
        // Sí — mark entregado, then open invoice dialog
        const now = new Date();
        const { data, error } = await supabase.from("purchases").update({
          estado_pedido: "entregado",
          fecha_entrega_real: now.toISOString().slice(0, 10),
          received_by: profile.id,
          received_at: now.toISOString(),
        }).eq("id", recepcionPedido.id).select("*").single();
        if (error) throw error;
        toast.success("Recepción confirmada — sube la factura para cerrar el pedido");
        setRecepcionPedido(null);
        setFacturaPedido(data as Purchase);
        setFacturaFile(null);
        await load();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setRecepcionBusy(false);
    }
  };

  // Invoice upload
  const submitFactura = async () => {
    if (!facturaPedido || !profile) return;
    if (!facturaFile) { toast.error("Debes seleccionar la factura"); return; }
    const ext = facturaFile.name.split(".").pop()?.toLowerCase() ?? "bin";
    if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) { toast.error("La factura debe ser PDF, JPG o PNG"); return; }
    setFacturaBusy(true);
    try {
      const path = `${profile.id}/${facturaPedido.id}-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("facturas").upload(path, facturaFile, { contentType: facturaFile.type, upsert: false });
      if (up.error) throw up.error;
      const now = new Date().toISOString();
      const { error } = await supabase.from("purchases").update({
        factura_url: path,
        estado_pedido: "facturado",
        factura_uploaded_at: now,
        factura_uploaded_by: profile.id,
      }).eq("id", facturaPedido.id);
      if (error) throw error;
      toast.success("Factura registrada — evalúa al proveedor para cerrar el pedido");
      const pedido = facturaPedido;
      setFacturaPedido(null);
      setFacturaFile(null);
      await load();
      openEvaluacion(pedido);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al subir la factura");
    } finally {
      setFacturaBusy(false);
    }
  };

  // Evaluation flow
  const openEvaluacion = (p: Purchase) => {
    setEvalPedido(p);
    setEvalRating(0);
    setEvalComentario("");
  };

  const submitEvaluacion = async () => {
    if (!evalPedido) return;
    if (evalRating < 1) { toast.error("Selecciona una calificación"); return; }
    if (!evalComentario.trim()) { toast.error("El comentario es obligatorio"); return; }
    setEvalBusy(true);
    const { error } = await supabase.rpc("submit_purchase_evaluation", {
      _purchase_id: evalPedido.id,
      _calificacion: evalRating,
      _comentario: evalComentario.trim(),
    });
    setEvalBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Evaluación registrada — se notificó al proveedor y al administrador");
    setEvalPedido(null);
    await load();
  };


  // History
  const openHistory = async (p: Purchase) => {
    setHistoryPedido(p);
    setHistoryItems([]);
    const { data } = await supabase
      .from("purchase_reschedules")
      .select("*").eq("purchase_id", p.id).order("created_at", { ascending: true });
    const items = (data as Reschedule[]) ?? [];
    setHistoryItems(items);
    const userIds = Array.from(new Set([
      p.buyer_id, p.received_by ?? "", p.factura_uploaded_by ?? "",
      ...items.map((i) => i.created_by),
    ].filter(Boolean)));
    if (userIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id,nombre,apellido,email").in("id", userIds);
      const map: Record<string, string> = {};
      ((profs as { id: string; nombre: string | null; apellido: string | null; email: string | null }[]) ?? []).forEach((u) => {
        map[u.id] = `${u.nombre ?? ""} ${u.apellido ?? ""}`.trim() || (u.email ?? "");
      });
      setUserNames(map);
    }
  };

  const exportExcel = async () => {
    try {
      if (!filtered || filtered.length === 0) { toast.error("No hay pedidos para exportar"); return; }
      const buyerIds = Array.from(new Set(filtered.map((r) => r.buyer_id).filter(Boolean)));
      let buyerMap: Record<string, string> = {};
      if (buyerIds.length) {
        const { data: profs } = await supabase.from("profiles").select("id,nombre,apellido").in("id", buyerIds);
        buyerMap = Object.fromEntries(
          ((profs as { id: string; nombre: string | null; apellido: string | null }[]) ?? []).map(
            (p) => [p.id, `${p.nombre ?? ""} ${p.apellido ?? ""}`.trim()]
          )
        );
      }
      const rowsOut = filtered.map((r) => ({
        Fecha: r.fecha_compra ? new Date(r.fecha_compra + "T00:00:00") : null,
        "Fecha comprometida": r.fecha_entrega_comprometida ? new Date(r.fecha_entrega_comprometida + "T00:00:00") : null,
        "Fecha entrega real": r.fecha_entrega_real ? new Date(r.fecha_entrega_real + "T00:00:00") : null,
        Estado: ESTADO_LABEL[r.estado_pedido],
        Departamento: deptName(r.department_id),
        Producto: matName(r.material_id),
        Proveedor: supName(r.supplier_id),
        Cantidad: Number(r.cantidad),
        Unidad: r.unidad,
        "Precio Total": Number(r.precio_total),
        Factura: r.factura_url ? "Sí" : "No",
        Usuario: buyerMap[r.buyer_id] || "",
      }));
      const ws = XLSX.utils.json_to_sheet(rowsOut, { cellDates: true });
      const range = XLSX.utils.decode_range(ws["!ref"] as string);
      for (let c = range.s.c; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r: 0, c });
        const cell = ws[addr];
        if (cell) cell.s = { font: { bold: true } };
      }
      for (let r = 1; r <= range.e.r; r++) {
        [0, 1, 2].forEach((c) => { const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell) cell.z = "yyyy-mm-dd"; });
        const totalCell = ws[XLSX.utils.encode_cell({ r, c: 9 })];
        if (totalCell) totalCell.z = '"$"#,##0.00" MXN"';
      }
      const headers = Object.keys(rowsOut[0]);
      ws["!cols"] = headers.map((h) => {
        const maxLen = Math.max(h.length, ...rowsOut.map((r) => {
          const v = (r as Record<string, unknown>)[h];
          if (v == null) return 0;
          if (v instanceof Date) return 10;
          return String(v).length;
        }));
        return { wch: Math.min(maxLen + 2, 40) };
      });
      (ws as unknown as { "!views"?: unknown[] })["!views"] = [{ ySplit: 1 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Pedidos");
      const todayStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `pedidos_${todayStr}.xlsx`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al exportar");
    }
  };

  const dashboardCards = [
    { label: "Gastado este mes", value: money(stats?.total_mes), icon: DollarSign, color: "text-primary" },
    { label: "Gastado este año", value: money(stats?.total_anio), icon: TrendingUp, color: "text-success" },
    { label: "Número de pedidos", value: stats?.num_compras ?? 0, icon: ShoppingCart, color: "text-chart-5" },
    { label: "Proveedor top", value: stats?.proveedor_top ?? "—", icon: Truck, color: "text-warning" },
    { label: "Producto top", value: stats?.insumo_top ?? "—", icon: Package, color: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Pedidos</h1>
          <p className="text-muted-foreground">Registro, recepción y facturación de pedidos a proveedores</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportExcel}><FileDown className="h-4 w-4 mr-1.5" /> Exportar a Excel</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-1.5" /> Nuevo pedido</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>{editing ? "Editar pedido" : "Nuevo pedido"}</DialogTitle></DialogHeader>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Fecha del pedido</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Fecha comprometida de entrega</Label><Input type="date" value={fechaEntrega} onChange={(e) => setFechaEntrega(e.target.value)} /></div>
                <div className="space-y-1.5">
                  <Label>Departamento</Label>
                  <Select value={departmentId} onValueChange={(v) => { setDepartmentId(v); setMaterialId(""); }}>
                    <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                    <SelectContent>{depts.map((d) => <SelectItem key={d.id} value={d.id}>{d.nombre}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Producto</Label>
                  <Select value={materialId} onValueChange={onMaterialChange} disabled={!departmentId}>
                    <SelectTrigger><SelectValue placeholder={departmentId ? "Selecciona…" : "Selecciona departamento"} /></SelectTrigger>
                    <SelectContent>{filteredMaterials.map((m) => <SelectItem key={m.id} value={m.id}>{m.nombre}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Proveedor <span className="text-xs text-muted-foreground">(solo proveedores aprobados)</span></Label>
                  <Select value={supplierId} onValueChange={setSupplierId}>
                    <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                    <SelectContent>
                      {approvedSuppliers.length === 0 && <div className="px-3 py-2 text-xs text-muted-foreground">No hay proveedores aprobados</div>}
                      {approvedSuppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.empresa || `${s.nombre} ${s.apellido}`}</SelectItem>)}
                    </SelectContent>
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
                <div className="space-y-1.5 sm:col-span-2"><Label>Observaciones</Label><Textarea rows={2} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} /></div>

                {(totalPreview || costoDiaPreview) && (
                  <div className="sm:col-span-2 rounded-md border bg-muted/40 p-3 text-sm grid grid-cols-2 gap-2">
                    <div><span className="text-muted-foreground">Total: </span><span className="font-semibold">{money(totalPreview)} MXN</span></div>
                    <div><span className="text-muted-foreground">Costo por día: </span><span className="font-medium">{money(costoDiaPreview)}</span></div>
                  </div>
                )}
                {analysis && analysis.num_compras > 0 && (
                  <div className="sm:col-span-2 rounded-md border p-3 text-sm space-y-1">
                    <div className="font-medium mb-1">Histórico de este producto</div>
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

      {pendientesRecepcion.length > 0 && (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><PackageCheck className="h-5 w-5 text-warning" /> Pendientes de Recepción ({pendientesRecepcion.length})</CardTitle>
            <p className="text-sm text-muted-foreground">Pedidos cuya fecha comprometida de entrega ya llegó. Registra la recepción para continuar.</p>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha comprometida</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead>Proveedor</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendientesRecepcion.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap font-medium">{p.fecha_entrega_comprometida}</TableCell>
                      <TableCell>{matName(p.material_id)}</TableCell>
                      <TableCell>{supName(p.supplier_id)}</TableCell>
                      <TableCell className="text-right">{money(p.precio_total)}</TableCell>
                      <TableCell>{estadoBadge(p.estado_pedido)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => openRecepcion(p)}>
                          <ClipboardCheck className="h-4 w-4 mr-1.5" /> Registrar recepción
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Filtros</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1.5"><Label className="text-xs">Desde</Label><Input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} /></div>
            <div className="space-y-1.5"><Label className="text-xs">Hasta</Label><Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label className="text-xs">Estado</Label>
              <Select value={filterEstado} onValueChange={(v) => setFilterEstado(v as "__all" | EstadoPedido)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">Todos</SelectItem>
                  <SelectItem value="pendiente_entrega">Pendiente de entrega</SelectItem>
                  <SelectItem value="reprogramado">Reprogramado</SelectItem>
                  <SelectItem value="entregado">Entregado</SelectItem>
                  <SelectItem value="facturado">Facturado</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
              <Label className="text-xs">Producto</Label>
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
        <CardHeader><CardTitle>Historial de pedidos</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden md:table-cell">Proveedor</TableHead>
                  <TableHead className="hidden lg:table-cell">Comprometida</TableHead>
                  <TableHead className="text-right">Cantidad</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Factura</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows === null && <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Cargando…</TableCell></TableRow>}
                {filtered?.length === 0 && <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Sin pedidos</TableCell></TableRow>}
                {filtered?.map((p) => {
                  const canReceive = p.estado_pedido === "pendiente_entrega" || p.estado_pedido === "reprogramado";
                  const canUploadInvoice = p.estado_pedido === "entregado";
                  const needsEval = p.estado_pedido === "facturado" && !!p.factura_url && !evaluatedIds.has(p.id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap">{p.fecha_compra}</TableCell>
                      <TableCell>{estadoBadge(p.estado_pedido)}</TableCell>
                      <TableCell className="font-medium">{matName(p.material_id)}</TableCell>
                      <TableCell className="hidden md:table-cell">{supName(p.supplier_id)}</TableCell>
                      <TableCell className="hidden lg:table-cell text-xs whitespace-nowrap">{p.fecha_entrega_comprometida ?? "—"}</TableCell>
                      <TableCell className="text-right">{p.cantidad} {p.unidad}</TableCell>
                      <TableCell className="text-right font-medium">{money(p.precio_total)}</TableCell>
                      <TableCell>
                        {p.factura_url ? (
                          <Button size="icon" variant="ghost" onClick={() => openFactura(p.factura_url!)}><FileText className="h-4 w-4" /></Button>
                        ) : <span className="text-muted-foreground text-xs">—</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canReceive && (
                            <Button size="sm" variant="outline" onClick={() => openRecepcion(p)} title="Registrar recepción">
                              <ClipboardCheck className="h-4 w-4" />
                            </Button>
                          )}
                          {canUploadInvoice && (
                            <Button size="sm" onClick={() => { setFacturaPedido(p); setFacturaFile(null); }} title="Subir factura">
                              <FileText className="h-4 w-4 mr-1" /> Factura
                            </Button>
                          )}
                          {needsEval && (
                            <Button size="sm" onClick={() => openEvaluacion(p)} title="Evaluar al proveedor">
                              <Star className="h-4 w-4 mr-1" /> Evaluar
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" onClick={() => openHistory(p)} title="Historial"><HistoryIcon className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" onClick={() => openEdit(p)} title="Editar"><Pencil className="h-4 w-4" /></Button>
                          {isAdmin && <Button size="icon" variant="ghost" onClick={() => remove(p)} title="Eliminar"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Reception dialog */}
      <Dialog open={!!recepcionPedido} onOpenChange={(o) => { if (!o) setRecepcionPedido(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5" /> Registrar recepción</DialogTitle></DialogHeader>
          {recepcionPedido && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><span className="font-medium">{matName(recepcionPedido.material_id)}</span></div>
                <div><span className="text-muted-foreground">Proveedor: </span><span className="font-medium">{supName(recepcionPedido.supplier_id)}</span></div>
                <div><span className="text-muted-foreground">Fecha comprometida: </span><span className="font-medium">{recepcionPedido.fecha_entrega_comprometida ?? "—"}</span></div>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">¿El proveedor entregó en la fecha comprometida?</Label>
                <div className="flex gap-2">
                  <Button variant={recepcionRespuesta === "si" ? "default" : "outline"} onClick={() => setRecepcionRespuesta("si")}>Sí</Button>
                  <Button variant={recepcionRespuesta === "no" ? "default" : "outline"} onClick={() => setRecepcionRespuesta("no")}>No</Button>
                </div>
              </div>
              {recepcionRespuesta === "no" && (
                <div className="space-y-2 rounded-md border p-3 bg-warning/5">
                  <div className="space-y-1.5">
                    <Label>Nueva fecha comprometida *</Label>
                    <Input type="date" value={nuevaFecha} onChange={(e) => setNuevaFecha(e.target.value)} min={today} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Motivo del retraso *</Label>
                    <Select value={motivoRetraso} onValueChange={setMotivoRetraso}>
                      <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                      <SelectContent>{MOTIVOS_RETRASO.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Detalle (opcional)</Label>
                    <Textarea rows={2} value={motivoDetalle} onChange={(e) => setMotivoDetalle(e.target.value)} />
                  </div>
                </div>
              )}
              {recepcionRespuesta === "si" && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>Al confirmar la recepción el pedido pasará a <b>Entregado</b> y deberás subir la factura para cerrarlo.</AlertDescription>
                </Alert>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecepcionPedido(null)} disabled={recepcionBusy}>Cancelar</Button>
            <Button onClick={submitRecepcion} disabled={recepcionBusy || !recepcionRespuesta}>{recepcionBusy ? "Guardando…" : "Confirmar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invoice dialog */}
      <Dialog open={!!facturaPedido} onOpenChange={(o) => { if (!o && !facturaBusy) setFacturaPedido(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Registrar factura</DialogTitle></DialogHeader>
          {facturaPedido && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><span className="font-medium">{matName(facturaPedido.material_id)}</span></div>
                <div><span className="text-muted-foreground">Proveedor: </span><span className="font-medium">{supName(facturaPedido.supplier_id)}</span></div>
                <div><span className="text-muted-foreground">Total: </span><span className="font-medium">{money(facturaPedido.precio_total)}</span></div>
              </div>
              <div className="space-y-1.5">
                <Label>Factura (PDF, JPG o PNG) *</Label>
                <Input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) => setFacturaFile(e.target.files?.[0] ?? null)} />
              </div>
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>No se puede cerrar el pedido sin factura. Al subirla, el pedido pasará a <b>Facturado</b>.</AlertDescription>
              </Alert>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setFacturaPedido(null)} disabled={facturaBusy}>Cancelar</Button>
            <Button onClick={submitFactura} disabled={facturaBusy || !facturaFile}>{facturaBusy ? "Subiendo…" : "Registrar factura"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History dialog */}
      <Dialog open={!!historyPedido} onOpenChange={(o) => { if (!o) setHistoryPedido(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><HistoryIcon className="h-5 w-5" /> Historial del pedido</DialogTitle></DialogHeader>
          {historyPedido && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 grid sm:grid-cols-2 gap-2 text-xs">
                <div><span className="text-muted-foreground">Producto: </span><span className="font-medium">{matName(historyPedido.material_id)}</span></div>
                <div><span className="text-muted-foreground">Proveedor: </span><span className="font-medium">{supName(historyPedido.supplier_id)}</span></div>
                <div><span className="text-muted-foreground">Fecha de creación: </span><span className="font-medium">{new Date(historyPedido.created_at).toLocaleString("es-MX")}</span></div>
                <div><span className="text-muted-foreground">Usuario que creó: </span><span className="font-medium">{userNames[historyPedido.buyer_id] ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Fecha comprometida original: </span><span className="font-medium">{historyPedido.fecha_entrega_original ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Fecha comprometida vigente: </span><span className="font-medium">{historyPedido.fecha_entrega_comprometida ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Fecha real de entrega: </span><span className="font-medium">{historyPedido.fecha_entrega_real ?? "—"}</span></div>
                <div><span className="text-muted-foreground">Recibido por: </span><span className="font-medium">{historyPedido.received_by ? (userNames[historyPedido.received_by] ?? "—") : "—"}</span></div>
                <div><span className="text-muted-foreground">Factura subida: </span><span className="font-medium">{historyPedido.factura_uploaded_at ? new Date(historyPedido.factura_uploaded_at).toLocaleString("es-MX") : "—"}</span></div>
                <div><span className="text-muted-foreground">Subida por: </span><span className="font-medium">{historyPedido.factura_uploaded_by ? (userNames[historyPedido.factura_uploaded_by] ?? "—") : "—"}</span></div>
              </div>
              <div>
                <div className="font-medium mb-2">Reprogramaciones ({historyItems.length})</div>
                {historyItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No hay reprogramaciones registradas.</p>
                ) : (
                  <div className="space-y-2">
                    {historyItems.map((h, i) => (
                      <div key={h.id} className="rounded-md border p-2 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Reprogramación #{i + 1}</span>
                          <span className="text-muted-foreground">{new Date(h.created_at).toLocaleString("es-MX")}</span>
                        </div>
                        <div>De <b>{h.fecha_anterior ?? "—"}</b> a <b>{h.fecha_nueva}</b></div>
                        <div><span className="text-muted-foreground">Motivo: </span>{h.motivo}{h.motivo_detalle ? ` — ${h.motivo_detalle}` : ""}</div>
                        <div><span className="text-muted-foreground">Usuario: </span>{userNames[h.created_by] ?? "—"}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setHistoryPedido(null)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Evaluation dialog */}
      <Dialog open={!!evalPedido} onOpenChange={(o) => { if (!o && !evalBusy) setEvalPedido(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Star className="h-5 w-5" /> Evaluar al proveedor</DialogTitle></DialogHeader>
          {evalPedido && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border p-3 bg-muted/30 text-xs space-y-1">
                <div><span className="text-muted-foreground">Producto: </span><span className="font-medium">{matName(evalPedido.material_id)}</span></div>
                <div><span className="text-muted-foreground">Proveedor: </span><span className="font-medium">{supName(evalPedido.supplier_id)}</span></div>
                <div><span className="text-muted-foreground">Total: </span><span className="font-medium">{money(evalPedido.precio_total)}</span></div>
              </div>
              <div className="space-y-1.5">
                <Label>Calificación *</Label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button key={i} type="button" onClick={() => setEvalRating(i)} aria-label={`${i} estrellas`}>
                      <Star className={`h-8 w-8 ${i <= evalRating ? "fill-warning text-warning" : "text-muted-foreground/40"}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Comentario *</Label>
                <Textarea rows={4} value={evalComentario} onChange={(e) => setEvalComentario(e.target.value)}
                  placeholder="Ej. Excelente calidad y cumplimiento." />
              </div>
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>La evaluación es obligatoria para cerrar el pedido y no podrás modificarla después. Solo un administrador puede cambiarla con justificación.</AlertDescription>
              </Alert>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEvalPedido(null)} disabled={evalBusy}>Más tarde</Button>
            <Button onClick={submitEvaluacion} disabled={evalBusy || evalRating < 1 || !evalComentario.trim()}>
              {evalBusy ? "Guardando…" : "Enviar evaluación"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
