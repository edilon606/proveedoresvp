
-- UNITS catalog (fixed)
CREATE TABLE public.units (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL
);
GRANT SELECT ON public.units TO authenticated;
GRANT ALL ON public.units TO service_role;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated view units"
  ON public.units FOR SELECT TO authenticated USING (true);

INSERT INTO public.units (code, label) VALUES
  ('kg', 'Kilogramo'),
  ('ton', 'Tonelada'),
  ('metro', 'Metro'),
  ('pieza', 'Pieza'),
  ('caja', 'Caja'),
  ('rollo', 'Rollo'),
  ('paquete', 'Paquete'),
  ('litro', 'Litro');

-- DEPARTMENTS
CREATE TABLE public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments TO authenticated;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin/Compras view departments"
  ON public.departments FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras create departments"
  ON public.departments FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras update departments"
  ON public.departments FOR UPDATE TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'))
  WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin delete departments"
  ON public.departments FOR DELETE TO authenticated
  USING (public.is_approved_admin(auth.uid()));

-- Seed departments examples
INSERT INTO public.departments (nombre, descripcion) VALUES
  ('Playo', 'Materiales tipo playo'),
  ('Tela', 'Telas y textiles'),
  ('Etiquetas', 'Etiquetas y rotulación'),
  ('Empaque', 'Materiales de empaque'),
  ('Cartón', 'Productos de cartón'),
  ('Logística', 'Servicios logísticos'),
  ('Producción', 'Insumos de producción');

-- MATERIALS
CREATE TABLE public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  nombre TEXT NOT NULL,
  unidad_default TEXT NOT NULL REFERENCES public.units(code) ON DELETE RESTRICT,
  descripcion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX materials_department_idx ON public.materials(department_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;
GRANT ALL ON public.materials TO service_role;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin/Compras view materials"
  ON public.materials FOR SELECT TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras create materials"
  ON public.materials FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras update materials"
  ON public.materials FOR UPDATE TO authenticated
  USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'))
  WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin delete materials"
  ON public.materials FOR DELETE TO authenticated
  USING (public.is_approved_admin(auth.uid()));

-- Extend profile permissions for Module 2
CREATE POLICY "Compras update supplier profiles"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'compras') AND rol = 'proveedor')
  WITH CHECK (public.has_role(auth.uid(), 'compras') AND rol = 'proveedor');

CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Suppliers stats RPC
CREATE OR REPLACE FUNCTION public.suppliers_stats()
RETURNS TABLE (total BIGINT, activos BIGINT, pendientes BIGINT, rechazados BIGINT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.profiles WHERE rol = 'proveedor'),
    (SELECT count(*) FROM public.profiles WHERE rol = 'proveedor' AND estado = 'aprobado'),
    (SELECT count(*) FROM public.profiles WHERE rol = 'proveedor' AND estado = 'pendiente'),
    (SELECT count(*) FROM public.profiles WHERE rol = 'proveedor' AND estado = 'rechazado');
END;
$$;
GRANT EXECUTE ON FUNCTION public.suppliers_stats() TO authenticated;

-- Suppliers list RPC (for admin/compras): bypasses profile RLS only for proveedor rows
CREATE OR REPLACE FUNCTION public.list_suppliers()
RETURNS TABLE (
  id UUID, nombre TEXT, apellido TEXT, email TEXT, estado public.user_status,
  empresa TEXT, rfc TEXT, telefono TEXT, created_at TIMESTAMPTZ
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  RETURN QUERY
  SELECT p.id, p.nombre, p.apellido, p.email, p.estado, p.empresa, p.rfc, p.telefono, p.created_at
  FROM public.profiles p
  WHERE p.rol = 'proveedor'
  ORDER BY p.created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.list_suppliers() TO authenticated;
