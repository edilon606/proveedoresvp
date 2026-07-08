
-- 1) Prevent self privilege escalation on profiles: block rol/estado changes for non-staff
CREATE OR REPLACE FUNCTION public.profiles_guard_role_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras') THEN
    RETURN NEW;
  END IF;
  IF NEW.rol IS DISTINCT FROM OLD.rol OR NEW.estado IS DISTINCT FROM OLD.estado THEN
    RAISE EXCEPTION 'No autorizado a modificar rol o estado';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard_role_status ON public.profiles;
CREATE TRIGGER trg_profiles_guard_role_status
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_guard_role_status();

-- 2) Tighten appointment_history INSERT policy
DROP POLICY IF EXISTS "Appt history insert" ON public.appointment_history;
CREATE POLICY "Appt history insert" ON public.appointment_history
FOR INSERT TO authenticated
WITH CHECK (
  actor_id = auth.uid()
  AND (
    public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
    OR EXISTS (
      SELECT 1 FROM public.supplier_appointments a
      WHERE a.id = appointment_history.appointment_id
        AND a.supplier_id = auth.uid()
    )
  )
);

-- 3) Tighten tender_history INSERT policy: suppliers must have a quote on the tender
DROP POLICY IF EXISTS "Insert history" ON public.tender_history;
CREATE POLICY "Insert history" ON public.tender_history
FOR INSERT TO authenticated
WITH CHECK (
  actor_id = auth.uid()
  AND (
    public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
    OR EXISTS (
      SELECT 1 FROM public.tender_quotes q
      WHERE q.tender_id = tender_history.tender_id
        AND q.supplier_id = auth.uid()
    )
  )
);

-- 4) Restrict tender_requirements SELECT to staff or suppliers assigned to tender's category
DROP POLICY IF EXISTS "View tender requirements" ON public.tender_requirements;
CREATE POLICY "View tender requirements" ON public.tender_requirements
FOR SELECT TO authenticated
USING (
  public.is_approved_admin(auth.uid())
  OR public.has_role(auth.uid(),'compras')
  OR EXISTS (
    SELECT 1
    FROM public.tenders t
    JOIN public.supplier_category_assignments a
      ON a.category_id = t.category_id AND a.supplier_id = auth.uid()
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE t.id = tender_requirements.tender_id
      AND p.rol = 'proveedor'
      AND p.estado IN ('licitante','aprobado')
  )
);

-- 5) Revoke EXECUTE on SECURITY DEFINER functions from anon/PUBLIC (keep authenticated + service_role)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
