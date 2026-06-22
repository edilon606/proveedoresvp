CREATE OR REPLACE FUNCTION public.register_profile(p_nombre text, p_apellido text, p_email text, p_rol app_role, p_empresa text DEFAULT NULL::text, p_rfc text DEFAULT NULL::text, p_telefono text DEFAULT NULL::text)
 RETURNS user_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_status public.user_status := 'pendiente';
  v_approved_admins INT;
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
    WHERE r.role = 'admin' AND p.estado = 'aprobado';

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

  RETURN v_status;
END;
$function$;