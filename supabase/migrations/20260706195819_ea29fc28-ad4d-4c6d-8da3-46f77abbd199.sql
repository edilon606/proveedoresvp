
-- Split the overly permissive UPDATE policy on tender_quotes and lock
-- approval/recommendation columns to admin/compras via a trigger.

DROP POLICY IF EXISTS "Update quote" ON public.tender_quotes;

-- Staff (admin/compras): full update rights
CREATE POLICY "Staff update quote"
ON public.tender_quotes
FOR UPDATE
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'))
WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

-- Suppliers: may only update their own quote while tender is open,
-- and cannot change supplier_id or tender_id.
CREATE POLICY "Supplier update own quote"
ON public.tender_quotes
FOR UPDATE
TO authenticated
USING (
  supplier_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.tenders t
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE t.id = tender_quotes.tender_id
      AND t.estado = 'abierta'
      AND p.estado IN ('licitante','aprobado')
  )
)
WITH CHECK (
  supplier_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.tenders t
    WHERE t.id = tender_quotes.tender_id
      AND t.estado = 'abierta'
  )
);

-- Trigger: block non-staff from modifying approval/recommendation columns
CREATE OR REPLACE FUNCTION public.tender_quotes_guard_staff_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') THEN
    RETURN NEW;
  END IF;

  IF NEW.aprobacion_estado IS DISTINCT FROM OLD.aprobacion_estado
     OR NEW.recomendado IS DISTINCT FROM OLD.recomendado
     OR NEW.recomendado_por IS DISTINCT FROM OLD.recomendado_por
     OR NEW.recomendado_at IS DISTINCT FROM OLD.recomendado_at
     OR NEW.comentarios_recomendacion IS DISTINCT FROM OLD.comentarios_recomendacion
     OR NEW.aprobado_por IS DISTINCT FROM OLD.aprobado_por
     OR NEW.aprobado_at IS DISTINCT FROM OLD.aprobado_at
     OR NEW.motivo_rechazo IS DISTINCT FROM OLD.motivo_rechazo
     OR NEW.cumple_requisitos IS DISTINCT FROM OLD.cumple_requisitos
     OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
     OR NEW.tender_id IS DISTINCT FROM OLD.tender_id
  THEN
    RAISE EXCEPTION 'No autorizado a modificar campos de evaluación/aprobación';
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_tender_quotes_guard_staff_fields ON public.tender_quotes;
CREATE TRIGGER trg_tender_quotes_guard_staff_fields
BEFORE UPDATE ON public.tender_quotes
FOR EACH ROW EXECUTE FUNCTION public.tender_quotes_guard_staff_fields();
