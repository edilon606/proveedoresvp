
-- Enums
DO $$ BEGIN
  CREATE TYPE public.recommendation_status AS ENUM ('pendiente','aprobada','rechazada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM ('pendiente','confirmada','reagendada','realizada','cancelada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Extend tender_quotes
ALTER TABLE public.tender_quotes
  ADD COLUMN IF NOT EXISTS comentarios_recomendacion text,
  ADD COLUMN IF NOT EXISTS aprobacion_estado public.recommendation_status,
  ADD COLUMN IF NOT EXISTS aprobado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS aprobado_at timestamptz,
  ADD COLUMN IF NOT EXISTS motivo_rechazo text;

-- Appointments
CREATE TABLE IF NOT EXISTS public.supplier_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id uuid NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES public.tender_quotes(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  hora time NOT NULL,
  lugar text,
  contacto text,
  observaciones text,
  estado public.appointment_status NOT NULL DEFAULT 'pendiente',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_appointments TO authenticated;
GRANT ALL ON public.supplier_appointments TO service_role;
ALTER TABLE public.supplier_appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Appointments select" ON public.supplier_appointments FOR SELECT TO authenticated
USING (
  public.is_approved_admin(auth.uid())
  OR public.has_role(auth.uid(),'compras')
  OR supplier_id = auth.uid()
);
CREATE POLICY "Appointments admin/compras insert" ON public.supplier_appointments FOR INSERT TO authenticated
WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));
CREATE POLICY "Appointments update" ON public.supplier_appointments FOR UPDATE TO authenticated
USING (
  public.is_approved_admin(auth.uid())
  OR public.has_role(auth.uid(),'compras')
  OR supplier_id = auth.uid()
) WITH CHECK (
  public.is_approved_admin(auth.uid())
  OR public.has_role(auth.uid(),'compras')
  OR supplier_id = auth.uid()
);
CREATE POLICY "Appointments admin delete" ON public.supplier_appointments FOR DELETE TO authenticated
USING (public.is_approved_admin(auth.uid()));

CREATE TRIGGER supplier_appointments_touch
BEFORE UPDATE ON public.supplier_appointments
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS sa_supplier_idx ON public.supplier_appointments(supplier_id);
CREATE INDEX IF NOT EXISTS sa_fecha_idx ON public.supplier_appointments(fecha);
CREATE UNIQUE INDEX IF NOT EXISTS sa_quote_unique ON public.supplier_appointments(quote_id);

-- History
CREATE TABLE IF NOT EXISTS public.appointment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.supplier_appointments(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  evento text NOT NULL,
  comentarios text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.appointment_history TO authenticated;
GRANT ALL ON public.appointment_history TO service_role;
ALTER TABLE public.appointment_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Appt history select" ON public.appointment_history FOR SELECT TO authenticated
USING (
  public.is_approved_admin(auth.uid())
  OR public.has_role(auth.uid(),'compras')
  OR EXISTS (SELECT 1 FROM public.supplier_appointments a WHERE a.id = appointment_id AND a.supplier_id = auth.uid())
);
CREATE POLICY "Appt history insert" ON public.appointment_history FOR INSERT TO authenticated
WITH CHECK (actor_id = auth.uid());

CREATE INDEX IF NOT EXISTS ah_appt_idx ON public.appointment_history(appointment_id);

-- Extend mark_quote_recommended to capture comment + set aprobacion_estado
CREATE OR REPLACE FUNCTION public.recommend_quote(_quote_id uuid, _comentarios text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_tender uuid;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  SELECT tender_id INTO v_tender FROM public.tender_quotes WHERE id = _quote_id;
  IF v_tender IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  -- Clear previous recommendation for this tender
  UPDATE public.tender_quotes
    SET recomendado = false, recomendado_por = NULL, recomendado_at = NULL,
        comentarios_recomendacion = NULL, aprobacion_estado = NULL,
        aprobado_por = NULL, aprobado_at = NULL, motivo_rechazo = NULL
    WHERE tender_id = v_tender AND id <> _quote_id AND aprobacion_estado IS DISTINCT FROM 'aprobada';
  UPDATE public.tender_quotes
    SET recomendado = true, recomendado_por = auth.uid(), recomendado_at = now(),
        comentarios_recomendacion = NULLIF(trim(_comentarios),''),
        aprobacion_estado = 'pendiente',
        aprobado_por = NULL, aprobado_at = NULL, motivo_rechazo = NULL
    WHERE id = _quote_id;
  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (v_tender,'recomendacion_enviada',auth.uid(), jsonb_build_object('quote_id',_quote_id,'comentarios',_comentarios));
END $$;

CREATE OR REPLACE FUNCTION public.approve_recommendation(
  _quote_id uuid, _fecha date, _hora time, _lugar text, _contacto text, _observaciones text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_tender uuid; v_supplier uuid; v_appt uuid;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede aprobar'; END IF;
  SELECT tender_id, supplier_id INTO v_tender, v_supplier FROM public.tender_quotes WHERE id=_quote_id;
  IF v_tender IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  UPDATE public.tender_quotes
    SET aprobacion_estado='aprobada', aprobado_por=auth.uid(), aprobado_at=now(), motivo_rechazo=NULL
    WHERE id=_quote_id;
  INSERT INTO public.supplier_appointments(tender_id, quote_id, supplier_id, fecha, hora, lugar, contacto, observaciones, estado, created_by)
  VALUES (v_tender, _quote_id, v_supplier, _fecha, _hora, NULLIF(trim(_lugar),''), NULLIF(trim(_contacto),''), NULLIF(trim(_observaciones),''), 'pendiente', auth.uid())
  RETURNING id INTO v_appt;
  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (v_tender,'recomendacion_aprobada',auth.uid(), jsonb_build_object('quote_id',_quote_id,'appointment_id',v_appt));
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (v_appt, auth.uid(), 'creada', 'Cita creada tras aprobación');
  RETURN v_appt;
END $$;

CREATE OR REPLACE FUNCTION public.reject_recommendation(_quote_id uuid, _motivo text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_tender uuid;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'Solo un administrador puede rechazar'; END IF;
  IF _motivo IS NULL OR length(trim(_motivo))=0 THEN RAISE EXCEPTION 'Debes capturar un motivo'; END IF;
  SELECT tender_id INTO v_tender FROM public.tender_quotes WHERE id=_quote_id;
  IF v_tender IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  UPDATE public.tender_quotes
    SET aprobacion_estado='rechazada', aprobado_por=auth.uid(), aprobado_at=now(),
        motivo_rechazo=trim(_motivo), recomendado=false
    WHERE id=_quote_id;
  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (v_tender,'recomendacion_rechazada',auth.uid(), jsonb_build_object('quote_id',_quote_id,'motivo',_motivo));
END $$;

CREATE OR REPLACE FUNCTION public.reschedule_appointment(
  _id uuid, _fecha date, _hora time, _lugar text, _contacto text, _observaciones text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  UPDATE public.supplier_appointments
    SET fecha=_fecha, hora=_hora,
        lugar=COALESCE(NULLIF(trim(_lugar),''), lugar),
        contacto=COALESCE(NULLIF(trim(_contacto),''), contacto),
        observaciones=COALESCE(NULLIF(trim(_observaciones),''), observaciones),
        estado='reagendada'
    WHERE id=_id;
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, payload)
  VALUES (_id, auth.uid(), 'reagendada', jsonb_build_object('fecha',_fecha,'hora',_hora));
END $$;

CREATE OR REPLACE FUNCTION public.confirm_appointment(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_sup uuid;
BEGIN
  SELECT supplier_id INTO v_sup FROM public.supplier_appointments WHERE id=_id;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
  IF v_sup <> auth.uid() AND NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  UPDATE public.supplier_appointments SET estado='confirmada' WHERE id=_id AND estado IN ('pendiente','reagendada');
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento) VALUES (_id, auth.uid(), 'confirmada');
END $$;

CREATE OR REPLACE FUNCTION public.request_appointment_change(_id uuid, _comentarios text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_sup uuid;
BEGIN
  SELECT supplier_id INTO v_sup FROM public.supplier_appointments WHERE id=_id;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
  IF v_sup <> auth.uid() THEN RAISE EXCEPTION 'Solo el proveedor puede solicitar cambio'; END IF;
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (_id, auth.uid(), 'cambio_solicitado', _comentarios);
END $$;

CREATE OR REPLACE FUNCTION public.cancel_appointment(_id uuid, _comentarios text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_sup uuid; v_estado public.appointment_status;
BEGIN
  SELECT supplier_id, estado INTO v_sup, v_estado FROM public.supplier_appointments WHERE id=_id;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
  IF v_sup = auth.uid() AND v_estado = 'confirmada' THEN
    RAISE EXCEPTION 'No puedes cancelar una cita ya confirmada';
  END IF;
  IF v_sup <> auth.uid() AND NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  UPDATE public.supplier_appointments SET estado='cancelada' WHERE id=_id;
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (_id, auth.uid(), 'cancelada', _comentarios);
END $$;

CREATE OR REPLACE FUNCTION public.complete_appointment(_id uuid, _comentarios text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  UPDATE public.supplier_appointments SET estado='realizada' WHERE id=_id;
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (_id, auth.uid(), 'realizada', _comentarios);
END $$;

CREATE OR REPLACE FUNCTION public.convert_supplier_after_visit(_appointment_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_sup uuid; v_estado public.appointment_status;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  SELECT supplier_id, estado INTO v_sup, v_estado FROM public.supplier_appointments WHERE id=_appointment_id;
  IF v_sup IS NULL THEN RAISE EXCEPTION 'Cita no encontrada'; END IF;
  IF v_estado <> 'realizada' THEN RAISE EXCEPTION 'La cita debe estar en estado REALIZADA'; END IF;
  UPDATE public.profiles SET estado='aprobado' WHERE id=v_sup AND rol='proveedor' AND estado IN ('licitante','inactivo');
  IF NOT FOUND THEN RAISE EXCEPTION 'Proveedor no elegible o ya aprobado'; END IF;
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (_appointment_id, auth.uid(), 'proveedor_convertido', 'Licitante convertido a Proveedor Aprobado');
END $$;

CREATE OR REPLACE FUNCTION public.list_pending_approvals()
RETURNS TABLE(
  quote_id uuid, tender_id uuid, material_nombre text, supplier_id uuid,
  supplier_nombre text, precio_unitario numeric, precio_total numeric, tiempo_entrega_dias int,
  archivo_url text, foto_url text, comentarios_recomendacion text,
  recomendado_por uuid, recomendado_por_nombre text, recomendado_at timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN RAISE EXCEPTION 'No autorizado'; END IF;
  RETURN QUERY
  SELECT q.id, q.tender_id, m.nombre, q.supplier_id,
         COALESCE(sp.empresa, sp.nombre || ' ' || sp.apellido),
         q.precio_unitario, q.precio_total, q.tiempo_entrega_dias,
         q.archivo_url, q.foto_url, q.comentarios_recomendacion,
         q.recomendado_por, COALESCE(rp.nombre || ' ' || rp.apellido, rp.email),
         q.recomendado_at
  FROM public.tender_quotes q
  JOIN public.tenders t ON t.id = q.tender_id
  JOIN public.materials m ON m.id = t.material_id
  JOIN public.profiles sp ON sp.id = q.supplier_id
  LEFT JOIN public.profiles rp ON rp.id = q.recomendado_por
  WHERE q.aprobacion_estado = 'pendiente'
  ORDER BY q.recomendado_at DESC NULLS LAST;
END $$;
