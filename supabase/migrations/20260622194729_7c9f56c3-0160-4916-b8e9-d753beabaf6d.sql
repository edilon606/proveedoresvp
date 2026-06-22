
CREATE TABLE public.purchases (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  cantidad NUMERIC(14,3) NOT NULL CHECK (cantidad > 0),
  unidad TEXT NOT NULL REFERENCES public.units(code),
  precio_total NUMERIC(14,2) NOT NULL CHECK (precio_total >= 0),
  precio_unitario NUMERIC(14,4) NOT NULL,
  dias_abasto INTEGER NOT NULL CHECK (dias_abasto > 0),
  costo_por_dia NUMERIC(14,4) NOT NULL,
  factura_url TEXT,
  observaciones TEXT,
  fecha_compra DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_purchases_material ON public.purchases(material_id);
CREATE INDEX idx_purchases_supplier ON public.purchases(supplier_id);
CREATE INDEX idx_purchases_department ON public.purchases(department_id);
CREATE INDEX idx_purchases_fecha ON public.purchases(fecha_compra DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchases TO authenticated;
GRANT ALL ON public.purchases TO service_role;

ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin y Compras pueden ver compras" ON public.purchases
  FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin y Compras pueden crear compras" ON public.purchases
  FOR INSERT TO authenticated
  WITH CHECK ((public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')) AND buyer_id = auth.uid());

CREATE POLICY "Admin y Compras pueden editar compras" ON public.purchases
  FOR UPDATE TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin puede eliminar compras" ON public.purchases
  FOR DELETE TO authenticated
  USING (public.is_approved_admin(auth.uid()));

-- Storage policies for 'facturas' bucket
CREATE POLICY "Admin/Compras pueden subir facturas"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'facturas' AND (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')));

CREATE POLICY "Admin/Compras pueden ver facturas"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'facturas' AND (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')));

CREATE POLICY "Admin/Compras pueden actualizar facturas"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'facturas' AND (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')));

CREATE POLICY "Admin puede borrar facturas"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'facturas' AND public.is_approved_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.purchases_stats()
RETURNS TABLE(
  total_mes NUMERIC,
  total_anio NUMERIC,
  num_compras BIGINT,
  proveedor_top TEXT,
  insumo_top TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT
    COALESCE((SELECT SUM(precio_total) FROM public.purchases WHERE fecha_compra >= date_trunc('month', current_date)), 0),
    COALESCE((SELECT SUM(precio_total) FROM public.purchases WHERE fecha_compra >= date_trunc('year', current_date)), 0),
    (SELECT COUNT(*) FROM public.purchases),
    (SELECT COALESCE(p.empresa, p.nombre || ' ' || p.apellido)
       FROM public.purchases pu JOIN public.profiles p ON p.id = pu.supplier_id
       GROUP BY p.id, p.empresa, p.nombre, p.apellido
       ORDER BY COUNT(*) DESC LIMIT 1),
    (SELECT m.nombre FROM public.purchases pu JOIN public.materials m ON m.id = pu.material_id
       GROUP BY m.id, m.nombre ORDER BY COUNT(*) DESC LIMIT 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.material_price_analysis(_material_id UUID)
RETURNS TABLE(
  ultimo NUMERIC,
  promedio NUMERIC,
  maximo NUMERIC,
  minimo NUMERIC,
  variacion_pct NUMERIC,
  num_compras BIGINT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_last NUMERIC;
  v_avg NUMERIC;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  SELECT precio_unitario INTO v_last FROM public.purchases
    WHERE material_id = _material_id ORDER BY fecha_compra DESC, created_at DESC LIMIT 1;
  SELECT AVG(precio_unitario) INTO v_avg FROM public.purchases WHERE material_id = _material_id;
  RETURN QUERY
  SELECT
    v_last,
    v_avg,
    (SELECT MAX(precio_unitario) FROM public.purchases WHERE material_id = _material_id),
    (SELECT MIN(precio_unitario) FROM public.purchases WHERE material_id = _material_id),
    CASE WHEN v_avg IS NULL OR v_avg = 0 OR v_last IS NULL THEN NULL
         ELSE ROUND(((v_last - v_avg) / v_avg) * 100, 2) END,
    (SELECT COUNT(*) FROM public.purchases WHERE material_id = _material_id);
END;
$$;
