
CREATE OR REPLACE FUNCTION public.award_tender(_tender_id uuid, _quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier uuid;
  v_estado public.user_status;
  v_aprob public.recommendation_status;
  v_appt_estado public.appointment_status;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'Solo Compras o un administrador pueden adjudicar';
  END IF;

  SELECT supplier_id, aprobacion_estado
    INTO v_supplier, v_aprob
    FROM public.tender_quotes
    WHERE id = _quote_id AND tender_id = _tender_id;

  IF v_supplier IS NULL THEN RAISE EXCEPTION 'Cotización no encontrada'; END IF;
  IF v_aprob IS DISTINCT FROM 'aprobada' THEN
    RAISE EXCEPTION 'La recomendación debe estar aprobada por el Administrador antes de adjudicar';
  END IF;

  SELECT estado INTO v_appt_estado
    FROM public.supplier_appointments
    WHERE quote_id = _quote_id
    ORDER BY created_at DESC
    LIMIT 1;

  IF v_appt_estado IS NULL THEN
    RAISE EXCEPTION 'No existe cita registrada para esta cotización';
  END IF;
  IF v_appt_estado <> 'realizada' THEN
    RAISE EXCEPTION 'La cita debe estar marcada como REALIZADA para poder adjudicar';
  END IF;

  UPDATE public.tenders
    SET estado='adjudicada',
        awarded_quote_id=_quote_id,
        awarded_at=now(),
        awarded_by=auth.uid()
    WHERE id=_tender_id;

  SELECT estado INTO v_estado FROM public.profiles WHERE id=v_supplier;
  IF v_estado IN ('licitante','inactivo') THEN
    UPDATE public.profiles SET estado='aprobado' WHERE id=v_supplier;
  END IF;

  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (_tender_id,'adjudicada',auth.uid(),
          jsonb_build_object('quote_id',_quote_id,'supplier_id',v_supplier));
END
$function$;
