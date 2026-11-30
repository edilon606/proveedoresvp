CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id
    AND (p.estado = 'aprobado' OR (p.rol = 'proveedor' AND p.estado = 'licitante')))
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_user(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_active_user(uuid) TO authenticated;

DROP POLICY IF EXISTS "All authenticated view units" ON public.units;
CREATE POLICY "Active users view units" ON public.units FOR SELECT TO authenticated
  USING (public.is_active_user(auth.uid()));

DROP POLICY IF EXISTS "Authenticated read materials" ON public.materials;
CREATE POLICY "Active users read materials" ON public.materials FOR SELECT TO authenticated
  USING (public.is_active_user(auth.uid()));

DROP POLICY IF EXISTS "Authenticated read categories" ON public.supplier_categories;
CREATE POLICY "Active users read categories" ON public.supplier_categories FOR SELECT TO authenticated
  USING (activo = true OR public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'::app_role));