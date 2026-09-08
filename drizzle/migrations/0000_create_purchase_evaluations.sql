-- ============ Evaluación de calidad, apelación y auditoría ============

CREATE TABLE public.purchase_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL UNIQUE REFERENCES public.purchases(id),
  material_id UUID NOT NULL REFERENCES public.materials(id),
  supplier_id UUID NOT NULL REFERENCES public.profiles(id),
  buyer_id UUID NOT NULL REFERENCES public.profiles(id),
  calificacion SMALLINT NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
  calificacion_original SMALLINT NOT NULL CHECK (calificacion_original BETWEEN 1 AND 5),
  comentario TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.purchase_evaluations TO authenticated;
GRANT ALL ON public.purchase_evaluations TO service_role;
ALTER TABLE public.purchase_evaluations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff ve evaluaciones" ON public.purchase_evaluations
  FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

CREATE POLICY "Proveedor ve sus evaluaciones" ON public.purchase_evaluations
  FOR SELECT TO authenticated
  USING (supplier_id = auth.uid());

CREATE TABLE public.purchase_evaluation_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id UUID NOT NULL UNIQUE REFERENCES public.purchase_evaluations(id),
  author_id UUID NOT NULL REFERENCES public.profiles(id),
  mensaje TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.purchase_evaluation_replies TO authenticated;
GRANT ALL ON public.purchase_evaluation_replies TO service_role;
ALTER TABLE public.purchase_evaluation_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff ve respuestas" ON public.purchase_evaluation_replies
  FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

CREATE POLICY "Proveedor ve su respuesta" ON public.purchase_evaluation_replies
  FOR SELECT TO authenticated
  USING (author_id = auth.uid());

CREATE TABLE public.purchase_evaluation_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id UUID NOT NULL REFERENCES public.purchase_evaluations(id),
  calificacion_anterior SMALLINT NOT NULL,
  calificacion_nueva SMALLINT NOT NULL,
  motivo TEXT NOT NULL,
  admin_id UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.purchase_evaluation_changes TO authenticated;
GRANT ALL ON public.purchase_evaluation_changes TO service_role;
ALTER TABLE public.purchase_evaluation_changes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff ve cambios" ON public.purchase_evaluation_changes
  FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

CREATE POLICY "Proveedor ve cambios de sus evaluaciones" ON public.purchase_evaluation_changes
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_evaluations e WHERE e.id = evaluation_id AND e.supplier_id = auth.uid()));

CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  titulo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  ref_id UUID,
  leida BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver mis notificaciones" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Marcar mis notificaciones" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX idx_notifications_user ON public.notifications(user_id, leida, created_at DESC);
CREATE INDEX idx_eval_supplier ON public.purchase_evaluations(supplier_id);

-- ============ RPCs ============

CREATE OR REPLACE FUNCTION public.submit_purchase_evaluation(
  _purchase_id UUID, _calificacion SMALLINT, _comentario TEXT
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_p RECORD; v_eval UUID; v_com TEXT; v_mat TEXT; v_admin UUID;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF _calificacion IS NULL OR _calificacion < 1 OR _calificacion > 5 THEN
    RAISE EXCEPTION 'La calificación debe estar entre 1 y 5 estrellas';
  END IF;
  v_com := NULLIF(trim(COALESCE(_comentario,'')), '');
  IF v_com IS NULL THEN RAISE EXCEPTION 'El comentario es obligatorio'; END IF;

  SELECT * INTO v_p FROM public.purchases WHERE id = _purchase_id;
  IF v_p.id IS NULL THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
  IF v_p.estado_pedido <> 'facturado' OR v_p.factura_url IS NULL THEN
    RAISE EXCEPTION 'El pedido debe tener entrega confirmada y factura cargada';
  END IF;
  IF EXISTS (SELECT 1 FROM public.purchase_evaluations WHERE purchase_id = _purchase_id) THEN
    RAISE EXCEPTION 'Este pedido ya fue evaluado y no puede modificarse';
  END IF;

  INSERT INTO public.purchase_evaluations(purchase_id, material_id, supplier_id, buyer_id, calificacion, calificacion_original, comentario)
  VALUES (_purchase_id, v_p.material_id, v_p.supplier_id, auth.uid(), _calificacion, _calificacion, v_com)
  RETURNING id INTO v_eval;

  SELECT nombre INTO v_mat FROM public.materials WHERE id = v_p.material_id;

  INSERT INTO public.notifications(user_id, tipo, titulo, mensaje, ref_id)
  VALUES (v_p.supplier_id, 'evaluacion', 'Nueva evaluación recibida',
          format('Recibiste una calificación de %s estrella(s) por %s. Puedes responder una sola vez.', _calificacion, COALESCE(v_mat,'el pedido')), v_eval);

  FOR v_admin IN
    SELECT p.id FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE r.role = 'admin' AND p.estado = 'aprobado'
  LOOP
    INSERT INTO public.notifications(user_id, tipo, titulo, mensaje, ref_id)
    VALUES (v_admin, 'evaluacion', 'Nueva evaluación registrada',
            format('Se registró una evaluación de %s estrella(s) para %s.', _calificacion, COALESCE(v_mat,'un pedido')), v_eval);
  END LOOP;

  RETURN v_eval;
END $$;

CREATE OR REPLACE FUNCTION public.reply_purchase_evaluation(_evaluation_id UUID, _mensaje TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_sup UUID; v_buyer UUID; v_id UUID; v_msg TEXT; v_admin UUID; v_emp TEXT;
BEGIN
  v_msg := NULLIF(trim(COALESCE(_mensaje,'')), '');
  IF v_msg IS NULL THEN RAISE EXCEPTION 'La respuesta no puede estar vacía'; END IF;
  SELECT supplier_id, buyer_id INTO v_sup, v_buyer FROM public.purchase_evaluations WHERE id = _evaluation_id;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Evaluación no encontrada'; END IF;
  IF v_sup <> auth.uid() THEN RAISE EXCEPTION 'Solo el proveedor evaluado puede responder'; END IF;
  IF EXISTS (SELECT 1 FROM public.purchase_evaluation_replies WHERE evaluation_id = _evaluation_id) THEN
    RAISE EXCEPTION 'Ya registraste tu respuesta y no puede modificarse';
  END IF;

  INSERT INTO public.purchase_evaluation_replies(evaluation_id, author_id, mensaje)
  VALUES (_evaluation_id, auth.uid(), v_msg) RETURNING id INTO v_id;

  SELECT COALESCE(empresa, nombre || ' ' || apellido) INTO v_emp FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.notifications(user_id, tipo, titulo, mensaje, ref_id)
  VALUES (v_buyer, 'apelacion', 'Respuesta del proveedor',
          format('%s respondió a tu evaluación.', COALESCE(v_emp,'El proveedor')), _evaluation_id);

  FOR v_admin IN
    SELECT p.id FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id
    WHERE r.role = 'admin' AND p.estado = 'aprobado'
  LOOP
    INSERT INTO public.notifications(user_id, tipo, titulo, mensaje, ref_id)
    VALUES (v_admin, 'apelacion', 'Apelación de proveedor',
            format('%s respondió a una evaluación de calidad.', COALESCE(v_emp,'Un proveedor')), _evaluation_id);
  END LOOP;

  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_evaluation_rating(
  _evaluation_id UUID, _calificacion SMALLINT, _motivo TEXT
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_prev SMALLINT; v_sup UUID; v_buyer UUID; v_motivo TEXT;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo un administrador puede modificar calificaciones';
  END IF;
  IF _calificacion IS NULL OR _calificacion < 1 OR _calificacion > 5 THEN
    RAISE EXCEPTION 'La calificación debe estar entre 1 y 5 estrellas';
  END IF;
  v_motivo := NULLIF(trim(COALESCE(_motivo,'')), '');
  IF v_motivo IS NULL THEN RAISE EXCEPTION 'Debes capturar el motivo del cambio'; END IF;

  SELECT calificacion, supplier_id, buyer_id INTO v_prev, v_sup, v_buyer
  FROM public.purchase_evaluations WHERE id = _evaluation_id;
  IF v_prev IS NULL THEN RAISE EXCEPTION 'Evaluación no encontrada'; END IF;
  IF v_prev = _calificacion THEN RAISE EXCEPTION 'La nueva calificación es igual a la actual'; END IF;

  INSERT INTO public.purchase_evaluation_changes(evaluation_id, calificacion_anterior, calificacion_nueva, motivo, admin_id)
  VALUES (_evaluation_id, v_prev, _calificacion, v_motivo, auth.uid());

  UPDATE public.purchase_evaluations
    SET calificacion = _calificacion, updated_at = now()
    WHERE id = _evaluation_id;

  INSERT INTO public.notifications(user_id, tipo, titulo, mensaje, ref_id)
  VALUES (v_sup, 'evaluacion_modificada', 'Calificación actualizada',
          format('Un administrador cambió tu calificación de %s a %s estrella(s). Motivo: %s', v_prev, _calificacion, v_motivo), _evaluation_id),
         (v_buyer, 'evaluacion_modificada', 'Calificación actualizada',
          format('Un administrador cambió una calificación de %s a %s estrella(s). Motivo: %s', v_prev, _calificacion, v_motivo), _evaluation_id);
END $$;

CREATE OR REPLACE FUNCTION public.list_evaluations()
RETURNS TABLE(
  id uuid, purchase_id uuid, created_at timestamptz, updated_at timestamptz,
  calificacion smallint, calificacion_original smallint, comentario text,
  material_nombre text, fecha_compra date, precio_total numeric,
  supplier_id uuid, supplier_empresa text, supplier_contacto text,
  supplier_telefono text, supplier_email text, supplier_rfc text, supplier_estado user_status,
  buyer_id uuid, buyer_nombre text, buyer_email text,
  reply_id uuid, reply_mensaje text, reply_created_at timestamptz,
  num_cambios bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT e.id, e.purchase_id, e.created_at, e.updated_at,
         e.calificacion, e.calificacion_original, e.comentario,
         m.nombre, p.fecha_compra, p.precio_total,
         e.supplier_id,
         COALESCE(sp.empresa, sp.nombre || ' ' || sp.apellido),
         (sp.nombre || ' ' || sp.apellido), sp.telefono, sp.email, sp.rfc, sp.estado,
         e.buyer_id, COALESCE(bp.nombre || ' ' || bp.apellido, bp.email), bp.email,
         r.id, r.mensaje, r.created_at,
         (SELECT count(*) FROM public.purchase_evaluation_changes c WHERE c.evaluation_id = e.id)
  FROM public.purchase_evaluations e
  JOIN public.purchases p ON p.id = e.purchase_id
  JOIN public.materials m ON m.id = e.material_id
  JOIN public.profiles sp ON sp.id = e.supplier_id
  LEFT JOIN public.profiles bp ON bp.id = e.buyer_id
  LEFT JOIN public.purchase_evaluation_replies r ON r.evaluation_id = e.id
  ORDER BY e.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.list_my_evaluations()
RETURNS TABLE(
  id uuid, created_at timestamptz, calificacion smallint, comentario text,
  material_nombre text, fecha_compra date,
  reply_id uuid, reply_mensaje text, reply_created_at timestamptz,
  empresa text, contacto text, telefono text, email text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT e.id, e.created_at, e.calificacion, e.comentario,
         m.nombre, p.fecha_compra,
         r.id, r.mensaje, r.created_at,
         COALESCE(sp.empresa, sp.nombre || ' ' || sp.apellido),
         (sp.nombre || ' ' || sp.apellido), sp.telefono, sp.email
  FROM public.purchase_evaluations e
  JOIN public.purchases p ON p.id = e.purchase_id
  JOIN public.materials m ON m.id = e.material_id
  JOIN public.profiles sp ON sp.id = e.supplier_id
  LEFT JOIN public.purchase_evaluation_replies r ON r.evaluation_id = e.id
  WHERE e.supplier_id = auth.uid()
  ORDER BY e.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.evaluation_history(_evaluation_id UUID)
RETURNS TABLE(
  id uuid, calificacion_anterior smallint, calificacion_nueva smallint,
  motivo text, admin_id uuid, admin_nombre text, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')
          OR EXISTS (SELECT 1 FROM public.purchase_evaluations e WHERE e.id = _evaluation_id AND e.supplier_id = auth.uid())) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT c.id, c.calificacion_anterior, c.calificacion_nueva, c.motivo,
         c.admin_id, COALESCE(ap.nombre || ' ' || ap.apellido, ap.email), c.created_at
  FROM public.purchase_evaluation_changes c
  LEFT JOIN public.profiles ap ON ap.id = c.admin_id
  WHERE c.evaluation_id = _evaluation_id
  ORDER BY c.created_at ASC;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_scores()
RETURNS TABLE(supplier_id uuid, promedio numeric, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT e.supplier_id, ROUND(AVG(e.calificacion)::numeric, 2), count(*)
  FROM public.purchase_evaluations e GROUP BY e.supplier_id;
END $$;

CREATE OR REPLACE FUNCTION public.my_supplier_score()
RETURNS TABLE(promedio numeric, total bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ROUND(AVG(calificacion)::numeric, 2), count(*)
  FROM public.purchase_evaluations WHERE supplier_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.submit_purchase_evaluation(UUID, SMALLINT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reply_purchase_evaluation(UUID, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_evaluation_rating(UUID, SMALLINT, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.list_evaluations() FROM anon;
REVOKE EXECUTE ON FUNCTION public.list_my_evaluations() FROM anon;
REVOKE EXECUTE ON FUNCTION public.evaluation_history(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.supplier_scores() FROM anon;
REVOKE EXECUTE ON FUNCTION public.my_supplier_score() FROM anon;
