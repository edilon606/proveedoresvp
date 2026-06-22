CREATE OR REPLACE FUNCTION public.recover_first_admin()
RETURNS TABLE(recovered boolean, approved_admins integer, promoted_admin_id uuid, message text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_approved_admins integer := 0;
  v_oldest_admin_id uuid;
BEGIN
  SELECT count(*) INTO v_approved_admins
  FROM public.profiles p
  JOIN public.user_roles r ON r.user_id = p.id
  WHERE r.role = 'admin'
    AND p.rol = 'admin'
    AND p.estado = 'aprobado';

  RAISE NOTICE 'Administradores aprobados encontrados: %', v_approved_admins;

  IF v_approved_admins > 0 THEN
    RAISE NOTICE 'Resultado: Ya existe administrador aprobado. No se requiere recuperación.';
    RETURN QUERY SELECT false, v_approved_admins, NULL::uuid, 'Ya existe administrador aprobado.'::text;
    RETURN;
  END IF;

  SELECT p.id INTO v_oldest_admin_id
  FROM public.profiles p
  JOIN public.user_roles r ON r.user_id = p.id
  WHERE r.role = 'admin'
    AND p.rol = 'admin'
  ORDER BY p.created_at ASC, p.id ASC
  LIMIT 1;

  IF v_oldest_admin_id IS NULL THEN
    RAISE NOTICE 'Resultado: No existen administradores registrados.';
    RETURN QUERY SELECT false, v_approved_admins, NULL::uuid, 'No existen administradores registrados.'::text;
    RETURN;
  END IF;

  UPDATE public.profiles
  SET estado = 'aprobado'
  WHERE id = v_oldest_admin_id;

  RAISE NOTICE 'Administrador recuperado automáticamente.';
  RAISE NOTICE 'Resultado: Primer administrador detectado. Estado asignado: APROBADO. ID: %', v_oldest_admin_id;

  RETURN QUERY SELECT true, v_approved_admins, v_oldest_admin_id, 'Administrador recuperado automáticamente.'::text;
END;
$$;

GRANT EXECUTE ON FUNCTION public.recover_first_admin() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.register_profile(p_nombre text, p_apellido text, p_email text, p_rol app_role, p_empresa text DEFAULT NULL::text, p_rfc text DEFAULT NULL::text, p_telefono text DEFAULT NULL::text)
 RETURNS user_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_status public.user_status := 'pendiente';
  v_approved_admins INT;
  v_recovery RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'Profile already exists';
  END IF;

  IF p_rol = 'proveedor' THEN
    IF p_rfc IS NULL OR length(trim(p_rfc)) = 0 THEN
      RAISE EXCEPTION 'RFC es obligatorio';
    END IF;
    IF p_telefono IS NULL OR length(trim(p_telefono)) = 0 THEN
      RAISE EXCEPTION 'Teléfono es obligatorio';
    END IF;
    IF p_empresa IS NULL OR length(trim(p_empresa)) = 0 THEN
      RAISE EXCEPTION 'Empresa es obligatoria';
    END IF;
  END IF;

  IF p_rol = 'admin' THEN
    SELECT count(*) INTO v_approved_admins
    FROM public.profiles p
    JOIN public.user_roles r ON r.user_id = p.id
    WHERE r.role = 'admin'
      AND p.rol = 'admin'
      AND p.estado = 'aprobado';

    RAISE NOTICE 'Administradores aprobados encontrados: %', v_approved_admins;

    IF v_approved_admins = 0 THEN
      v_status := 'aprobado';
      RAISE NOTICE 'Primer administrador detectado. Estado asignado: APROBADO.';
    ELSE
      RAISE NOTICE 'Ya existe administrador aprobado. Estado asignado: PENDIENTE.';
    END IF;
  END IF;

  INSERT INTO public.profiles (id, nombre, apellido, email, rol, estado, empresa, rfc, telefono)
  VALUES (v_uid, p_nombre, p_apellido, p_email, p_rol, v_status, p_empresa, p_rfc, p_telefono);

  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, p_rol);

  IF p_rol = 'admin' THEN
    SELECT * INTO v_recovery FROM public.recover_first_admin() LIMIT 1;
    IF v_recovery.recovered THEN
      SELECT estado INTO v_status FROM public.profiles WHERE id = v_uid;
    END IF;
  END IF;

  RETURN v_status;
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_profile(text, text, text, app_role, text, text, text) TO authenticated, service_role;