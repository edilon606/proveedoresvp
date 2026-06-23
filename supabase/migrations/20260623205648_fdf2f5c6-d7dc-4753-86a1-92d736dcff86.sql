
-- 1) Allow anonymous read of active supplier categories (needed for registration form)
DROP POLICY IF EXISTS "Anon read active categories" ON public.supplier_categories;
CREATE POLICY "Anon read active categories" ON public.supplier_categories
  FOR SELECT TO anon USING (activo = true);
GRANT SELECT ON public.supplier_categories TO anon;

-- 2) Admin DELETE policy on profiles
DROP POLICY IF EXISTS "Admins delete profiles" ON public.profiles;
CREATE POLICY "Admins delete profiles" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_approved_admin(auth.uid()) AND id <> auth.uid());

-- 3) Make FKs that block deletion safe: SET NULL
ALTER TABLE public.tenders ALTER COLUMN created_by DROP NOT NULL;

ALTER TABLE public.tender_history DROP CONSTRAINT IF EXISTS tender_history_actor_id_fkey;
ALTER TABLE public.tender_history
  ADD CONSTRAINT tender_history_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.tenders DROP CONSTRAINT IF EXISTS tenders_created_by_fkey;
ALTER TABLE public.tenders
  ADD CONSTRAINT tenders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.tenders DROP CONSTRAINT IF EXISTS tenders_awarded_by_fkey;
ALTER TABLE public.tenders
  ADD CONSTRAINT tenders_awarded_by_fkey FOREIGN KEY (awarded_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.tender_quotes DROP CONSTRAINT IF EXISTS tender_quotes_recomendado_por_fkey;
ALTER TABLE public.tender_quotes
  ADD CONSTRAINT tender_quotes_recomendado_por_fkey FOREIGN KEY (recomendado_por) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 4) RPC for admin to delete a user (cascades through auth.users)
CREATE OR REPLACE FUNCTION public.admin_delete_user(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_purchases boolean;
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo un administrador aprobado puede eliminar usuarios';
  END IF;
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'No puedes eliminar tu propia cuenta';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.purchases
    WHERE buyer_id = _user_id OR supplier_id = _user_id
  ) INTO v_has_purchases;
  IF v_has_purchases THEN
    RAISE EXCEPTION 'No se puede eliminar: el usuario tiene compras asociadas en el historial';
  END IF;

  -- Cascades to profiles, user_roles, supplier_category_assignments, tender_quotes
  DELETE FROM auth.users WHERE id = _user_id;
END
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated, service_role;
