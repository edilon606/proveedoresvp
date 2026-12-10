CREATE OR REPLACE FUNCTION public.precheck_supplier_rfc(p_rfc text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE public.norm_rfc(rfc) = public.norm_rfc(p_rfc))
     AND NOT EXISTS (SELECT 1 FROM public.blocked_identities WHERE rfc_norm = public.norm_rfc(p_rfc));
$$;
REVOKE ALL ON FUNCTION public.precheck_supplier_rfc(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.precheck_supplier_rfc(text) TO anon, authenticated;