CREATE OR REPLACE FUNCTION public.award_tender(_tender_id uuid, _quote_id uuid, _justificacion text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier uuid; v_estado public.user_status; v_aprob public.recommendation_status;
  v_recomendado boolean; v_tender_estado text; v_awarded_price NUMERIC; v_lowest_price NUMERIC;
  v_lowest_quote_id UUID; v_lowest_supplier_id UUID; v_motivo TEXT;
  v_is_admin boolean := public.is_approved_admin(auth.uid());
BEGIN
  IF NOT (v_is_admin OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'Solo Compras o un administrador pueden adjudicar';
  END IF;
  SELECT estado INTO v_tender_estado FROM public.tenders WHERE id = _tender_id;
  IF v_tender_estado IS NULL THEN RAISE EXCEPTION 'Licitación no encontrada'; END IF;
  IF v_tender_estado = 'adjudicada' THEN RAISE EXCEPTION 'Esta licitación ya fue adjudicada'; END IF;
  IF _quote_id IS NULL THEN RAISE EXCEPTION 'No hay cotización seleccionada'; END IF;

  SELECT supplier_id, aprobacion_estado, precio_total, recomendado
    INTO v_supplier, v_aprob, v_awarded_price, v_recomendado
    FROM public.tender_quotes WHERE id = _quote_id AND tender_id = _tender_id;
  IF v_supplier IS NULL THEN RAISE EXCEPTION 'La cotización no existe o no pertenece a esta licitación'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_supplier) THEN
    RAISE EXCEPTION 'El proveedor de esta cotización no existe';
  END IF;
  IF v_aprob = 'rechazada' THEN RAISE EXCEPTION 'La recomendación fue rechazada por el Administrador'; END IF;

  IF v_aprob IS DISTINCT FROM 'aprobada' THEN
    IF v_is_admin AND v_recomendado AND v_aprob = 'pendiente' THEN
      UPDATE public.tender_quotes
        SET aprobacion_estado='aprobada', aprobado_por=auth.uid(), aprobado_at=now(), motivo_rechazo=NULL
        WHERE id=_quote_id;
      INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
      VALUES (_tender_id,'recomendacion_aprobada',auth.uid(), jsonb_build_object('quote_id',_quote_id));
    ELSIF v_aprob = 'pendiente' THEN
      RAISE EXCEPTION 'La recomendación está pendiente de aprobación por el Administrador';
    ELSE
      RAISE EXCEPTION 'Esta cotización no ha sido recomendada por Compras ni aprobada por el Administrador';
    END IF;
  END IF;

  SELECT id, supplier_id, precio_total INTO v_lowest_quote_id, v_lowest_supplier_id, v_lowest_price
    FROM public.tender_quotes WHERE tender_id = _tender_id ORDER BY precio_total ASC, created_at ASC LIMIT 1;

  IF v_lowest_quote_id IS DISTINCT FROM _quote_id AND v_lowest_price < v_awarded_price THEN
    v_motivo := NULLIF(trim(COALESCE(_justificacion, '')), '');
    IF v_motivo IS NULL THEN
      RAISE EXCEPTION 'JUSTIFICACION_REQUERIDA: La cotización adjudicada no es la más económica. Debe capturar el motivo.';
    END IF;
    INSERT INTO public.tender_award_justifications(tender_id, awarded_quote_id, awarded_supplier_id, awarded_price,
      lowest_quote_id, lowest_supplier_id, lowest_price, price_difference, motivo, created_by)
    VALUES (_tender_id, _quote_id, v_supplier, v_awarded_price, v_lowest_quote_id, v_lowest_supplier_id,
      v_lowest_price, v_awarded_price - v_lowest_price, v_motivo, auth.uid());
  END IF;

  UPDATE public.tenders SET estado='adjudicada', awarded_quote_id=_quote_id, awarded_at=now(), awarded_by=auth.uid()
    WHERE id=_tender_id;

  SELECT estado INTO v_estado FROM public.profiles WHERE id=v_supplier;
  IF v_estado IN ('licitante','inactivo') THEN
    UPDATE public.profiles SET estado='aprobado' WHERE id=v_supplier;
  END IF;

  INSERT INTO public.tender_history(tender_id, evento, actor_id, payload)
  VALUES (_tender_id,'adjudicada',auth.uid(),
    jsonb_build_object('quote_id',_quote_id,'supplier_id',v_supplier,'precio_total',v_awarded_price));
END
$function$;