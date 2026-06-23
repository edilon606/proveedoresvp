
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
                 WHERE t.typname='user_status' AND e.enumlabel='licitante') THEN
    ALTER TYPE public.user_status ADD VALUE 'licitante';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.supplier_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  descripcion text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_categories TO authenticated;
GRANT ALL ON public.supplier_categories TO service_role;
ALTER TABLE public.supplier_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read categories" ON public.supplier_categories;
CREATE POLICY "Authenticated read categories" ON public.supplier_categories FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admin manage categories insert" ON public.supplier_categories;
CREATE POLICY "Admin manage categories insert" ON public.supplier_categories FOR INSERT TO authenticated WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "Admin manage categories update" ON public.supplier_categories;
CREATE POLICY "Admin manage categories update" ON public.supplier_categories FOR UPDATE TO authenticated USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "Admin delete categories" ON public.supplier_categories;
CREATE POLICY "Admin delete categories" ON public.supplier_categories FOR DELETE TO authenticated USING (public.is_approved_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.supplier_category_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.supplier_categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, category_id)
);
CREATE INDEX IF NOT EXISTS sca_supplier_idx ON public.supplier_category_assignments(supplier_id);
CREATE INDEX IF NOT EXISTS sca_category_idx ON public.supplier_category_assignments(category_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_category_assignments TO authenticated;
GRANT ALL ON public.supplier_category_assignments TO service_role;
ALTER TABLE public.supplier_category_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View assignments" ON public.supplier_category_assignments;
CREATE POLICY "View assignments" ON public.supplier_category_assignments FOR SELECT TO authenticated USING (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') OR supplier_id = auth.uid()
);
DROP POLICY IF EXISTS "Create assignments" ON public.supplier_category_assignments;
CREATE POLICY "Create assignments" ON public.supplier_category_assignments FOR INSERT TO authenticated WITH CHECK (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') OR supplier_id = auth.uid()
);
DROP POLICY IF EXISTS "Update assignments" ON public.supplier_category_assignments;
CREATE POLICY "Update assignments" ON public.supplier_category_assignments FOR UPDATE TO authenticated USING (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')
) WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "Delete assignments" ON public.supplier_category_assignments;
CREATE POLICY "Delete assignments" ON public.supplier_category_assignments FOR DELETE TO authenticated USING (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') OR supplier_id = auth.uid()
);

ALTER TABLE public.materials ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.supplier_categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS materials_category_idx ON public.materials(category_id);

CREATE TABLE IF NOT EXISTS public.tenders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.supplier_categories(id) ON DELETE RESTRICT,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  unidad text NOT NULL REFERENCES public.units(code) ON DELETE RESTRICT,
  fecha_limite date NOT NULL,
  comentarios text,
  estado text NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta','cerrada','adjudicada')),
  awarded_quote_id uuid,
  awarded_at timestamptz,
  awarded_by uuid REFERENCES public.profiles(id),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tenders_category_idx ON public.tenders(category_id);
CREATE INDEX IF NOT EXISTS tenders_estado_idx ON public.tenders(estado);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenders TO authenticated;
GRANT ALL ON public.tenders TO service_role;
ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View tenders" ON public.tenders;
CREATE POLICY "View tenders" ON public.tenders FOR SELECT TO authenticated USING (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')
  OR EXISTS (SELECT 1 FROM public.supplier_category_assignments a WHERE a.supplier_id = auth.uid() AND a.category_id = tenders.category_id)
);
DROP POLICY IF EXISTS "Create tenders" ON public.tenders;
CREATE POLICY "Create tenders" ON public.tenders FOR INSERT TO authenticated WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "Update tenders" ON public.tenders;
CREATE POLICY "Update tenders" ON public.tenders FOR UPDATE TO authenticated USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "Delete tenders" ON public.tenders;
CREATE POLICY "Delete tenders" ON public.tenders FOR DELETE TO authenticated USING (public.is_approved_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.tender_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  precio_unitario numeric(14,4) NOT NULL CHECK (precio_unitario > 0),
  precio_total numeric(14,2) NOT NULL CHECK (precio_total > 0),
  tiempo_entrega_dias int NOT NULL CHECK (tiempo_entrega_dias >= 0),
  comentarios text,
  archivo_url text,
  recomendado boolean NOT NULL DEFAULT false,
  recomendado_por uuid REFERENCES public.profiles(id),
  recomendado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tender_id, supplier_id)
);
CREATE INDEX IF NOT EXISTS tq_tender_idx ON public.tender_quotes(tender_id);
CREATE INDEX IF NOT EXISTS tq_supplier_idx ON public.tender_quotes(supplier_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_quotes TO authenticated;
GRANT ALL ON public.tender_quotes TO service_role;
ALTER TABLE public.tender_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View quotes" ON public.tender_quotes;
CREATE POLICY "View quotes" ON public.tender_quotes FOR SELECT TO authenticated USING (
  public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') OR supplier_id = auth.uid()
);
DROP POLICY IF EXISTS "Supplier create own quote" ON public.tender_quotes;
CREATE POLICY "Supplier create own quote" ON public.tender_quotes FOR INSERT TO authenticated WITH CHECK (
  supplier_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.tenders t JOIN public.supplier_category_assignments a
      ON a.category_id = t.category_id AND a.supplier_id = auth.uid()
    WHERE t.id = tender_id AND t.estado = 'abierta'
  )
);
DROP POLICY IF EXISTS "Update quote" ON public.tender_quotes;
CREATE POLICY "Update quote" ON public.tender_quotes FOR UPDATE TO authenticated USING (
  (supplier_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id AND t.estado='abierta'))
  OR public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')
) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin delete quotes" ON public.tender_quotes;
CREATE POLICY "Admin delete quotes" ON public.tender_quotes FOR DELETE TO authenticated USING (public.is_approved_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.tender_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL,
  evento text NOT NULL,
  actor_id uuid REFERENCES public.profiles(id),
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tender_history_tender_idx ON public.tender_history(tender_id);
GRANT SELECT, INSERT ON public.tender_history TO authenticated;
GRANT ALL ON public.tender_history TO service_role;
ALTER TABLE public.tender_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin/Compras view history" ON public.tender_history;
CREATE POLICY "Admin/Compras view history" ON public.tender_history FOR SELECT TO authenticated USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
DROP POLICY IF EXISTS "System insert history" ON public.tender_history;
CREATE POLICY "System insert history" ON public.tender_history FOR INSERT TO authenticated WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS tenders_updated ON public.tenders;
CREATE TRIGGER tenders_updated BEFORE UPDATE ON public.tenders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS tender_quotes_updated ON public.tender_quotes;
CREATE TRIGGER tender_quotes_updated BEFORE UPDATE ON public.tender_quotes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- register_profile with categories
DROP FUNCTION IF EXISTS public.register_profile(text,text,text,app_role,text,text,text);
CREATE OR REPLACE FUNCTION public.register_profile(
  p_nombre text, p_apellido text, p_email text, p_rol app_role,
  p_empresa text DEFAULT NULL, p_rfc text DEFAULT NULL, p_telefono text DEFAULT NULL,
  p_categorias uuid[] DEFAULT NULL
) RETURNS user_status LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    RAISE NOTICE 'Administradores aprobados encontrados: %', v_approved_admins;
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
END $$;

DROP FUNCTION IF EXISTS public.suppliers_stats();
CREATE OR REPLACE FUNCTION public.suppliers_stats()
RETURNS TABLE(total bigint, activos bigint, licitantes bigint, pendientes bigint, rechazados bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  RETURN QUERY SELECT
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='aprobado'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='licitante'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='pendiente'),
    (SELECT count(*) FROM public.profiles WHERE rol='proveedor' AND estado='rechazado');
END $$;

CREATE OR REPLACE FUNCTION public.award_tender(_tender_id uuid, _quote_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_supplier uuid; v_estado public.user_status;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede adjudicar'; END IF;
  SELECT supplier_id INTO v_supplier FROM public.tender_quotes WHERE id = _quote_id AND tender_id = _tender_id;
  IF v_supplier IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  UPDATE public.tenders SET estado='adjudicada', awarded_quote_id=_quote_id, awarded_at=now(), awarded_by=auth.uid() WHERE id=_tender_id;
  SELECT estado INTO v_estado FROM public.profiles WHERE id=v_supplier;
  IF v_estado = 'licitante' THEN UPDATE public.profiles SET estado='aprobado' WHERE id=v_supplier; END IF;
  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (_tender_id,'adjudicada',auth.uid(), jsonb_build_object('quote_id',_quote_id,'supplier_id',v_supplier));
END $$;

CREATE OR REPLACE FUNCTION public.close_tender(_tender_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  UPDATE public.tenders SET estado='cerrada' WHERE id=_tender_id AND estado='abierta';
  INSERT INTO public.tender_history(tender_id,evento,actor_id) VALUES (_tender_id,'cerrada',auth.uid());
END $$;

CREATE OR REPLACE FUNCTION public.mark_quote_recommended(_quote_id uuid, _recomendado boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  UPDATE public.tender_quotes SET
    recomendado=_recomendado,
    recomendado_por=CASE WHEN _recomendado THEN auth.uid() ELSE NULL END,
    recomendado_at=CASE WHEN _recomendado THEN now() ELSE NULL END
    WHERE id=_quote_id;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id='cotizaciones') THEN
    EXECUTE 'DROP POLICY IF EXISTS "supplier upload quote" ON storage.objects';
    EXECUTE 'CREATE POLICY "supplier upload quote" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = ''cotizaciones'' AND (storage.foldername(name))[1] = auth.uid()::text)';
    EXECUTE 'DROP POLICY IF EXISTS "supplier view own quote" ON storage.objects';
    EXECUTE 'CREATE POLICY "supplier view own quote" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = ''cotizaciones'' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),''compras'')))';
  END IF;
END $$;
