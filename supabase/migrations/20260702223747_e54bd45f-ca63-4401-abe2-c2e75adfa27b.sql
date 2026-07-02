
-- Reemplaza approve_recommendation: solo aprueba, no agenda cita
DROP FUNCTION IF EXISTS public.approve_recommendation(uuid, date, time, text, text, text);

CREATE OR REPLACE FUNCTION public.approve_recommendation(_quote_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_tender uuid;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo un administrador puede aprobar';
  END IF;
  SELECT tender_id INTO v_tender FROM public.tender_quotes WHERE id = _quote_id;
  IF v_tender IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  UPDATE public.tender_quotes
    SET aprobacion_estado = 'aprobada', aprobado_por = auth.uid(), aprobado_at = now(), motivo_rechazo = NULL
    WHERE id = _quote_id;
  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (v_tender, 'recomendacion_aprobada', auth.uid(), jsonb_build_object('quote_id', _quote_id));
  RETURN _quote_id;
END $function$;

-- Compras (o Admin) agenda la cita inicial tras aprobación
CREATE OR REPLACE FUNCTION public.schedule_appointment(
  _quote_id uuid, _fecha date, _hora time, _lugar text, _contacto text, _observaciones text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tender uuid; v_supplier uuid; v_estado recommendation_status; v_appt uuid; v_exists uuid;
  v_is_admin boolean; v_is_compras boolean;
BEGIN
  v_is_admin := public.is_approved_admin(auth.uid());
  v_is_compras := public.has_role(auth.uid(), 'compras');
  IF NOT (v_is_admin OR v_is_compras) THEN
    RAISE EXCEPTION 'Solo Compras o un administrador pueden agendar la cita';
  END IF;
  SELECT tender_id, supplier_id, aprobacion_estado INTO v_tender, v_supplier, v_estado
  FROM public.tender_quotes WHERE id = _quote_id;
  IF v_tender IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  IF v_estado IS DISTINCT FROM 'aprobada' THEN
    RAISE EXCEPTION 'La recomendación aún no ha sido aprobada';
  END IF;
  SELECT id INTO v_exists FROM public.supplier_appointments WHERE quote_id = _quote_id;
  IF v_exists IS NOT NULL THEN RAISE EXCEPTION 'Ya existe una cita para esta cotización'; END IF;

  INSERT INTO public.supplier_appointments(tender_id, quote_id, supplier_id, fecha, hora, lugar, contacto, observaciones, estado, created_by)
  VALUES (v_tender, _quote_id, v_supplier, _fecha, _hora,
          NULLIF(trim(_lugar),''), NULLIF(trim(_contacto),''), NULLIF(trim(_observaciones),''),
          'pendiente', auth.uid())
  RETURNING id INTO v_appt;

  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (v_tender, 'cita_agendada', auth.uid(), jsonb_build_object('quote_id', _quote_id, 'appointment_id', v_appt));
  INSERT INTO public.appointment_history(appointment_id, actor_id, evento, comentarios)
  VALUES (v_appt, auth.uid(), 'creada', 'Cita agendada por Compras');
  RETURN v_appt;
END $function$;

GRANT EXECUTE ON FUNCTION public.approve_recommendation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_appointment(uuid, date, time, text, text, text) TO authenticated;
