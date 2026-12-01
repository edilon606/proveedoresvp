CREATE OR REPLACE FUNCTION public.dashboard_price_comparison()
RETURNS TABLE(material_id uuid, material_nombre text, unidad text, department_id uuid, department_nombre text,
  category_id uuid, category_nombre text, precio_actual numeric, fecha_compra date, proveedor_compra text,
  precio_adjudicado numeric, fecha_adjudicacion timestamptz, proveedor_adjudicado text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _rol app_role; _estado user_status;
BEGIN
  SELECT p.rol, p.estado INTO _rol, _estado FROM profiles p WHERE p.id = auth.uid();
  IF _rol IS NULL THEN RETURN; END IF;
  IF _rol IN ('admin','compras') AND _estado <> 'aprobado' THEN RETURN; END IF;
  IF _rol = 'proveedor' AND _estado NOT IN ('aprobado','licitante') THEN RETURN; END IF;
  RETURN QUERY
  SELECT m.id, m.nombre, m.unidad_default, d.id, d.nombre, c.id, c.nombre,
    lp.precio_unitario, lp.fecha_compra, lp.empresa,
    la.precio_unitario, la.awarded_at, la.empresa
  FROM materials m
  JOIN departments d ON d.id = m.department_id
  LEFT JOIN supplier_categories c ON c.id = m.category_id
  LEFT JOIN LATERAL (
    SELECT pu.precio_unitario, pu.fecha_compra, sp.empresa FROM purchases pu
    LEFT JOIN profiles sp ON sp.id = pu.supplier_id
    WHERE pu.material_id = m.id ORDER BY pu.fecha_compra DESC, pu.created_at DESC LIMIT 1) lp ON true
  LEFT JOIN LATERAL (
    SELECT q.precio_unitario, t.awarded_at, sq.empresa FROM tenders t
    JOIN tender_quotes q ON q.id = t.awarded_quote_id AND q.tender_id = t.id
    LEFT JOIN profiles sq ON sq.id = q.supplier_id
    WHERE t.material_id = m.id AND t.estado = 'adjudicada'
    ORDER BY t.awarded_at DESC NULLS LAST LIMIT 1) la ON true
  WHERE m.activo
    AND (_rol IN ('admin','compras') OR m.category_id IN (
      SELECT a.category_id FROM supplier_category_assignments a WHERE a.supplier_id = auth.uid()))
  ORDER BY d.nombre, m.nombre;
END $$;
REVOKE EXECUTE ON FUNCTION public.dashboard_price_comparison() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.dashboard_price_comparison() TO authenticated;