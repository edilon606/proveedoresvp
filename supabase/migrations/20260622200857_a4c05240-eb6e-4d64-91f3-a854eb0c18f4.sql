REVOKE EXECUTE ON FUNCTION public.recover_first_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recover_first_admin() TO authenticated, service_role;