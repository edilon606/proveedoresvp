
-- 1) Migrate legacy provider statuses
UPDATE public.profiles SET estado='licitante' WHERE rol='proveedor' AND estado='pendiente';
UPDATE public.profiles SET estado='inactivo'  WHERE rol='proveedor' AND estado='rechazado';

-- 2) Add vigencia_dias
ALTER TABLE public.tender_quotes ADD COLUMN IF NOT EXISTS vigencia_dias integer;

-- 3) tender_history policies (was RLS-enabled without policies)
DROP POLICY IF EXISTS "View history" ON public.tender_history;
DROP POLICY IF EXISTS "Insert history" ON public.tender_history;
CREATE POLICY "View history" ON public.tender_history FOR SELECT
  USING (
    public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
    OR EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.tender_id = tender_history.tender_id AND q.supplier_id = auth.uid())
  );
CREATE POLICY "Insert history" ON public.tender_history FOR INSERT
  WITH CHECK (
    actor_id = auth.uid() AND (
      public.is_approved_admin(auth.uid())
      OR public.has_role(auth.uid(),'compras')
      OR EXISTS (
        SELECT 1 FROM public.tenders t
        JOIN public.supplier_category_assignments a ON a.category_id = t.category_id AND a.supplier_id = auth.uid()
        JOIN public.profiles p ON p.id = auth.uid()
        WHERE t.id = tender_history.tender_id AND p.rol='proveedor' AND p.estado IN ('licitante','aprobado')
      )
    )
  );

-- 4) Update tender_quotes INSERT to also allow "aprobado" providers (already allowed) and block "inactivo"
DROP POLICY IF EXISTS "Supplier create own quote" ON public.tender_quotes;
CREATE POLICY "Supplier create own quote" ON public.tender_quotes FOR INSERT
  WITH CHECK (
    supplier_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.tenders t
      JOIN public.supplier_category_assignments a ON a.category_id = t.category_id AND a.supplier_id = auth.uid()
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE t.id = tender_quotes.tender_id
        AND t.estado = 'abierta'
        AND p.rol = 'proveedor'
        AND p.estado IN ('licitante','aprobado')
    )
  );

DROP POLICY IF EXISTS "Update quote" ON public.tender_quotes;
CREATE POLICY "Update quote" ON public.tender_quotes FOR UPDATE
  USING (
    (supplier_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.tenders t JOIN public.profiles p ON p.id = auth.uid()
      WHERE t.id = tender_quotes.tender_id AND t.estado='abierta' AND p.estado IN ('licitante','aprobado')
    ))
    OR public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
  )
  WITH CHECK (true);

-- 5) Update tenders SELECT policy so "inactivo" providers can't see any tender
DROP POLICY IF EXISTS "View tenders" ON public.tenders;
CREATE POLICY "View tenders" ON public.tenders FOR SELECT
  USING (
    public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
    OR EXISTS (
      SELECT 1 FROM public.supplier_category_assignments a
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE a.supplier_id = auth.uid() AND a.category_id = tenders.category_id
        AND p.rol = 'proveedor' AND p.estado IN ('licitante','aprobado')
    )
  );

-- 6) Register profile: proveedor siempre "licitante" (no cambios de comportamiento, pero explícito)
CREATE OR REPLACE FUNCTION public.register_profile(p_nombre text, p_apellido text, p_email text, p_rol app_role, p_empresa text DEFAULT NULL::text, p_rfc text DEFAULT NULL::text, p_telefono text DEFAULT NULL::text, p_categorias uuid[] DEFAULT NULL::uuid[])
 RETURNS user_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_status public.user_status := 'pendiente';
  v_approved_admins int;
  v_recovery record;
  v_cat uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN RAISE EXCEPTION 'Profile already exists'; END IF;

  IF p_rol = 'proveedor' THEN
    IF p_rfc IS NULL OR length(trim(p_rfc))=0 THEN RAISE EXCEPTION 'RFC es obligatorio'; END IF;
    IF p_telefono IS NULL OR length(trim(p_telefono))=0 THEN RAISE EXCEPTION 'Teléfono es obligatorio'; END IF;
    IF p_empresa IS NULL OR length(trim(p_empresa))=0 THEN RAISE EXCEPTION 'Empresa es obligatoria'; END IF;
    IF p_categorias IS NULL OR array_length(p_categorias,1) IS NULL THEN
      RAISE EXCEPTION 'Debe seleccionar al menos una categoría';
    END IF;
    v_status := 'licitante';
  END IF;

  IF p_rol = 'admin' THEN
    SELECT count(*) INTO v_approved_admins FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
      WHERE r.role = 'admin' AND p.rol = 'admin' AND p.estado = 'aprobado';
  END IF;

  INSERT INTO public.profiles (id, nombre, apellido, email, rol, estado, empresa, rfc, telefono)
  VALUES (v_uid, p_nombre, p_apellido, p_email, p_rol, v_status, p_empresa, p_rfc, p_telefono);
  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, p_rol);

  IF p_rol = 'proveedor' AND p_categorias IS NOT NULL THEN
    FOREACH v_cat IN ARRAY p_categorias LOOP
      INSERT INTO public.supplier_category_assignments (supplier_id, category_id)
      VALUES (v_uid, v_cat) ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  IF p_rol = 'admin' THEN
    SELECT * INTO v_recovery FROM public.recover_first_admin() LIMIT 1;
    SELECT estado INTO v_status FROM public.profiles WHERE id = v_uid;
  END IF;

  RETURN v_status;
END $function$;

-- 7) Suppliers stats aligned to new states
CREATE OR REPLACE FUNCTION public.suppliers_stats()
 RETURNS TABLE(total bigint, activos bigint, licitantes bigint, pendientes bigint, rechazados bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  RETURN QUERY SELECT
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='aprobado'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='licitante'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='pendiente'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado IN ('rechazado','inactivo'));
END $function$;

-- 8) Admin actions to change supplier status without creating new user
CREATE OR REPLACE FUNCTION public.promote_supplier_to_approved(_supplier_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede promover proveedores'; END IF;
  UPDATE public.profiles SET estado='aprobado'
    WHERE id=_supplier_id AND rol='proveedor' AND estado IN ('licitante','inactivo');
  IF NOT FOUND THEN RAISE EXCEPTION 'Proveedor no encontrado o no elegible'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.set_supplier_inactive(_supplier_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede desactivar proveedores'; END IF;
  UPDATE public.profiles SET estado='inactivo'
    WHERE id=_supplier_id AND rol='proveedor';
  IF NOT FOUND THEN RAISE EXCEPTION 'Proveedor no encontrado'; END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.set_supplier_licitante(_supplier_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede reactivar proveedores'; END IF;
  UPDATE public.profiles SET estado='licitante'
    WHERE id=_supplier_id AND rol='proveedor';
  IF NOT FOUND THEN RAISE EXCEPTION 'Proveedor no encontrado'; END IF;
END $function$;
