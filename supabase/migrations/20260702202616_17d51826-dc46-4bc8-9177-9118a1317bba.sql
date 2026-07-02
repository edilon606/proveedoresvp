
-- Requirement type enum
DO $$ BEGIN
  CREATE TYPE public.requirement_type AS ENUM ('texto','numero','booleano','lista','archivo','fecha');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Add structured columns to tender_requirements
ALTER TABLE public.tender_requirements
  ADD COLUMN IF NOT EXISTS nombre TEXT,
  ADD COLUMN IF NOT EXISTS tipo public.requirement_type NOT NULL DEFAULT 'texto',
  ADD COLUMN IF NOT EXISTS valor_esperado TEXT,
  ADD COLUMN IF NOT EXISTS opciones TEXT[],
  ADD COLUMN IF NOT EXISTS obligatorio BOOLEAN NOT NULL DEFAULT true;

-- Backfill nombre from legacy requisito field
UPDATE public.tender_requirements SET nombre = requisito WHERE nombre IS NULL;

-- Make legacy requisito nullable (keep column for backward compatibility)
ALTER TABLE public.tender_requirements ALTER COLUMN requisito DROP NOT NULL;

-- Per-requirement responses attached to a quote
CREATE TABLE IF NOT EXISTS public.tender_quote_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES public.tender_quotes(id) ON DELETE CASCADE,
  requirement_id UUID NOT NULL REFERENCES public.tender_requirements(id) ON DELETE CASCADE,
  valor_texto TEXT,
  valor_numero NUMERIC,
  valor_bool BOOLEAN,
  valor_fecha DATE,
  archivo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (quote_id, requirement_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tender_quote_responses TO authenticated;
GRANT ALL ON public.tender_quote_responses TO service_role;

ALTER TABLE public.tender_quote_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View responses" ON public.tender_quote_responses FOR SELECT
  USING (
    public.is_approved_admin(auth.uid())
    OR public.has_role(auth.uid(),'compras')
    OR EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.id = quote_id AND q.supplier_id = auth.uid())
  );

CREATE POLICY "Supplier insert own responses" ON public.tender_quote_responses FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.id = quote_id AND q.supplier_id = auth.uid())
  );

CREATE POLICY "Supplier update own responses" ON public.tender_quote_responses FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.id = quote_id AND q.supplier_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.id = quote_id AND q.supplier_id = auth.uid()));

CREATE POLICY "Supplier delete own responses" ON public.tender_quote_responses FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.tender_quotes q WHERE q.id = quote_id AND q.supplier_id = auth.uid()));

CREATE TRIGGER trg_tqr_updated BEFORE UPDATE ON public.tender_quote_responses
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
