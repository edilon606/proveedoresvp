
-- ============ Tables ============
CREATE TABLE public.tender_award_justifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id UUID NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  awarded_quote_id UUID NOT NULL REFERENCES public.tender_quotes(id) ON DELETE RESTRICT,
  awarded_supplier_id UUID NOT NULL,
  awarded_price NUMERIC NOT NULL,
  lowest_quote_id UUID NOT NULL REFERENCES public.tender_quotes(id) ON DELETE RESTRICT,
  lowest_supplier_id UUID NOT NULL,
  lowest_price NUMERIC NOT NULL,
  price_difference NUMERIC NOT NULL,
  motivo TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tender_id)
);

GRANT SELECT, INSERT ON public.tender_award_justifications TO authenticated;
GRANT ALL ON public.tender_award_justifications TO service_role;
ALTER TABLE public.tender_award_justifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view all justifications"
ON public.tender_award_justifications FOR SELECT
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

CREATE POLICY "Affected supplier views own justification"
ON public.tender_award_justifications FOR SELECT
TO authenticated
USING (lowest_supplier_id = auth.uid());

-- No INSERT policy for regular users; only SECURITY DEFINER award_tender writes here.

CREATE TABLE public.tender_award_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  justification_id UUID NOT NULL UNIQUE REFERENCES public.tender_award_justifications(id) ON DELETE CASCADE,
  author_id UUID NOT NULL,
  mensaje TEXT NOT NULL,
  evidencia_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.tender_award_replies TO authenticated;
GRANT ALL ON public.tender_award_replies TO service_role;
ALTER TABLE public.tender_award_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view all replies"
ON public.tender_award_replies FOR SELECT
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

CREATE POLICY "Author views own reply"
ON public.tender_award_replies FOR SELECT
TO authenticated
USING (author_id = auth.uid());

CREATE POLICY "Affected supplier inserts own reply"
ON public.tender_award_replies FOR INSERT
TO authenticated
WITH CHECK (
  author_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.tender_award_justifications j
    WHERE j.id = justification_id
      AND j.lowest_supplier_id = auth.uid()
  )
);

-- ============ Update award_tender ============
DROP FUNCTION IF EXISTS public.award_tender(uuid, uuid);

CREATE OR REPLACE FUNCTION public.award_tender(
  _tender_id uuid,
  _quote_id uuid,
  _justificacion text DEFAULT NULL
)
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
  v_awarded_price NUMERIC;
  v_lowest_price NUMERIC;
  v_lowest_quote_id UUID;
  v_lowest_supplier_id UUID;
  v_motivo TEXT;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'Solo Compras o un administrador pueden adjudicar';
  END IF;

  SELECT supplier_id, aprobacion_estado, precio_total
    INTO v_supplier, v_aprob, v_awarded_price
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

  -- Find the lowest-priced quote for this tender
  SELECT id, supplier_id, precio_total
    INTO v_lowest_quote_id, v_lowest_supplier_id, v_lowest_price
    FROM public.tender_quotes
    WHERE tender_id = _tender_id
    ORDER BY precio_total ASC, created_at ASC
    LIMIT 1;

  -- If awarded quote is NOT the cheapest, require justification
  IF v_lowest_quote_id IS DISTINCT FROM _quote_id AND v_lowest_price < v_awarded_price THEN
    v_motivo := NULLIF(trim(COALESCE(_justificacion, '')), '');
    IF v_motivo IS NULL THEN
      RAISE EXCEPTION 'JUSTIFICACION_REQUERIDA: La cotización adjudicada no es la más económica. Debe capturar el motivo.';
    END IF;

    INSERT INTO public.tender_award_justifications(
      tender_id, awarded_quote_id, awarded_supplier_id, awarded_price,
      lowest_quote_id, lowest_supplier_id, lowest_price, price_difference,
      motivo, created_by
    ) VALUES (
      _tender_id, _quote_id, v_supplier, v_awarded_price,
      v_lowest_quote_id, v_lowest_supplier_id, v_lowest_price,
      v_awarded_price - v_lowest_price,
      v_motivo, auth.uid()
    );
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

REVOKE EXECUTE ON FUNCTION public.award_tender(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_tender(uuid, uuid, text) TO authenticated;
