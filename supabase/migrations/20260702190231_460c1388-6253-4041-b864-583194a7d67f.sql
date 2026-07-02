
-- Allow all authenticated users to read materials (needed so proveedores can see product name in tenders)
CREATE POLICY "Authenticated read materials"
ON public.materials FOR SELECT
TO authenticated
USING (true);

-- Tender requirements table
CREATE TABLE public.tender_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tender_id UUID NOT NULL REFERENCES public.tenders(id) ON DELETE CASCADE,
  requisito TEXT NOT NULL,
  orden INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_requirements TO authenticated;
GRANT ALL ON public.tender_requirements TO service_role;

ALTER TABLE public.tender_requirements ENABLE ROW LEVEL SECURITY;

-- View: anyone who can see the parent tender can see its requirements
CREATE POLICY "View tender requirements"
ON public.tender_requirements FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_requirements.tender_id)
);

CREATE POLICY "Admin/Compras insert requirements"
ON public.tender_requirements FOR INSERT
TO authenticated
WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras update requirements"
ON public.tender_requirements FOR UPDATE
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'))
WITH CHECK (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE POLICY "Admin/Compras delete requirements"
ON public.tender_requirements FOR DELETE
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(), 'compras'));

CREATE TRIGGER tender_requirements_touch
BEFORE UPDATE ON public.tender_requirements
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Add "cumple requisitos" column to tender_quotes
ALTER TABLE public.tender_quotes
ADD COLUMN IF NOT EXISTS cumple_requisitos BOOLEAN NOT NULL DEFAULT false;
