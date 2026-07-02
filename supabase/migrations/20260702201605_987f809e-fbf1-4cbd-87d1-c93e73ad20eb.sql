
CREATE OR REPLACE FUNCTION public.delete_tender(_tender_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo un administrador puede eliminar licitaciones';
  END IF;
  DELETE FROM public.tender_quotes WHERE tender_id = _tender_id;
  DELETE FROM public.tender_requirements WHERE tender_id = _tender_id;
  DELETE FROM public.tender_history WHERE tender_id = _tender_id;
  DELETE FROM public.tenders WHERE id = _tender_id;
END;
$$;
