
-- Enums
CREATE TYPE public.app_role AS ENUM ('admin', 'compras', 'proveedor');
CREATE TYPE public.user_status AS ENUM ('pendiente', 'aprobado', 'rechazado');

-- Profiles table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  apellido TEXT NOT NULL,
  email TEXT NOT NULL,
  rol public.app_role NOT NULL,
  estado public.user_status NOT NULL DEFAULT 'pendiente',
  empresa TEXT,
  rfc TEXT,
  telefono TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- user_roles (separate table for security)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer: has_role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Security definer: is approved admin
CREATE OR REPLACE FUNCTION public.is_approved_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = _user_id
      AND r.role = 'admin'
      AND p.estado = 'aprobado'
  )
$$;

-- RLS policies on profiles
CREATE POLICY "Users view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Admins view all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_approved_admin(auth.uid()));

CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins update any profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_approved_admin(auth.uid()))
  WITH CHECK (public.is_approved_admin(auth.uid()));

-- RLS policies on user_roles
CREATE POLICY "Users view own roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins view all roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.is_approved_admin(auth.uid()));

-- Registration RPC (security definer): inserts profile + role, auto-approves first admin
CREATE OR REPLACE FUNCTION public.register_profile(
  p_nombre TEXT,
  p_apellido TEXT,
  p_email TEXT,
  p_rol public.app_role,
  p_empresa TEXT DEFAULT NULL,
  p_rfc TEXT DEFAULT NULL,
  p_telefono TEXT DEFAULT NULL
)
RETURNS public.user_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_status public.user_status := 'pendiente';
  v_admin_count INT;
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
    SELECT count(*) INTO v_admin_count FROM public.user_roles WHERE role = 'admin';
    IF v_admin_count = 0 THEN
      v_status := 'aprobado';
    END IF;
  END IF;

  INSERT INTO public.profiles (id, nombre, apellido, email, rol, estado, empresa, rfc, telefono)
  VALUES (v_uid, p_nombre, p_apellido, p_email, p_rol, v_status, p_empresa, p_rfc, p_telefono);

  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, p_rol);

  RETURN v_status;
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_profile(TEXT, TEXT, TEXT, public.app_role, TEXT, TEXT, TEXT) TO authenticated;

-- Approval RPC: only approved admins can call
CREATE OR REPLACE FUNCTION public.set_user_status(_user_id UUID, _status public.user_status)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Solo administradores aprobados pueden cambiar estados';
  END IF;
  UPDATE public.profiles SET estado = _status WHERE id = _user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_user_status(UUID, public.user_status) TO authenticated;

-- Function to check current user status (for login flow, after auth)
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS TABLE (id UUID, nombre TEXT, apellido TEXT, email TEXT, rol public.app_role, estado public.user_status, empresa TEXT, rfc TEXT, telefono TEXT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, nombre, apellido, email, rol, estado, empresa, rfc, telefono
  FROM public.profiles WHERE id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- Dashboard stats for admins
CREATE OR REPLACE FUNCTION public.admin_stats()
RETURNS TABLE (total_usuarios BIGINT, pendientes BIGINT, compradores_activos BIGINT, proveedores_activos BIGINT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_approved_admin(auth.uid()) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.profiles),
    (SELECT count(*) FROM public.profiles WHERE estado = 'pendiente'),
    (SELECT count(*) FROM public.profiles WHERE estado = 'aprobado' AND rol = 'compras'),
    (SELECT count(*) FROM public.profiles WHERE estado = 'aprobado' AND rol = 'proveedor');
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_stats() TO authenticated;
