
-- 1) Enum for order state
DO $$ BEGIN
  CREATE TYPE public.purchase_status AS ENUM ('pendiente_entrega','reprogramado','entregado','facturado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) New columns on purchases (existing rows treated as facturado to preserve history)
ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS estado_pedido public.purchase_status NOT NULL DEFAULT 'facturado',
  ADD COLUMN IF NOT EXISTS fecha_entrega_comprometida date,
  ADD COLUMN IF NOT EXISTS fecha_entrega_original date,
  ADD COLUMN IF NOT EXISTS fecha_entrega_real date,
  ADD COLUMN IF NOT EXISTS received_by uuid,
  ADD COLUMN IF NOT EXISTS received_at timestamptz,
  ADD COLUMN IF NOT EXISTS factura_uploaded_at timestamptz,
  ADD COLUMN IF NOT EXISTS factura_uploaded_by uuid;

CREATE INDEX IF NOT EXISTS idx_purchases_estado_pedido ON public.purchases(estado_pedido);
CREATE INDEX IF NOT EXISTS idx_purchases_entrega ON public.purchases(fecha_entrega_comprometida);

-- 3) Reschedule history table
CREATE TABLE IF NOT EXISTS public.purchase_reschedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  fecha_anterior date NOT NULL,
  fecha_nueva date NOT NULL,
  motivo text NOT NULL,
  motivo_detalle text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.purchase_reschedules TO authenticated;
GRANT ALL ON public.purchase_reschedules TO service_role;

ALTER TABLE public.purchase_reschedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view reschedules"
ON public.purchase_reschedules FOR SELECT
TO authenticated
USING (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras'));

-- INSERT only via SECURITY DEFINER function reschedule_pedido (no direct policy)

CREATE INDEX IF NOT EXISTS idx_purchase_reschedules_purchase ON public.purchase_reschedules(purchase_id);

-- 4) Validation trigger: only create pedido if supplier is aprobado
--    and no prior non-facturado pedido for same (material, supplier)
CREATE OR REPLACE FUNCTION public.validate_new_pedido()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_supplier_estado public.user_status;
BEGIN
  -- Only enforce for orders that are not already fully closed (facturado).
  IF NEW.estado_pedido = 'facturado' THEN
    RETURN NEW;
  END IF;

  SELECT estado INTO v_supplier_estado FROM public.profiles WHERE id = NEW.supplier_id;
  IF v_supplier_estado IS DISTINCT FROM 'aprobado' THEN
    RAISE EXCEPTION 'Solo se pueden generar pedidos para proveedores con estado Aprobado.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.purchases
    WHERE material_id = NEW.material_id
      AND supplier_id = NEW.supplier_id
      AND estado_pedido <> 'facturado'
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) THEN
    RAISE EXCEPTION 'BLOQUEO_PEDIDO_PENDIENTE: Existe un pedido anterior de este producto con este proveedor que aún no tiene factura registrada. Debes completar ese proceso antes de generar un nuevo pedido.';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validate_new_pedido ON public.purchases;
CREATE TRIGGER trg_validate_new_pedido
BEFORE INSERT ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.validate_new_pedido();

REVOKE EXECUTE ON FUNCTION public.validate_new_pedido() FROM PUBLIC, anon;

-- 5) Reschedule RPC: atomic history insert + state update
CREATE OR REPLACE FUNCTION public.reschedule_pedido(
  _purchase_id uuid,
  _fecha_nueva date,
  _motivo text,
  _motivo_detalle text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_estado public.purchase_status;
  v_fecha_actual date;
BEGIN
  IF NOT (public.is_approved_admin(auth.uid()) OR public.has_role(auth.uid(),'compras')) THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;
  IF _motivo IS NULL OR length(trim(_motivo)) = 0 THEN
    RAISE EXCEPTION 'Debes capturar un motivo del retraso';
  END IF;
  IF _fecha_nueva IS NULL THEN
    RAISE EXCEPTION 'Debes indicar la nueva fecha comprometida';
  END IF;

  SELECT estado_pedido, fecha_entrega_comprometida
    INTO v_estado, v_fecha_actual
    FROM public.purchases
    WHERE id = _purchase_id
    FOR UPDATE;

  IF v_estado IS NULL THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
  IF v_estado NOT IN ('pendiente_entrega','reprogramado') THEN
    RAISE EXCEPTION 'Solo puedes reprogramar pedidos pendientes de entrega';
  END IF;

  INSERT INTO public.purchase_reschedules(
    purchase_id, fecha_anterior, fecha_nueva, motivo, motivo_detalle, created_by
  ) VALUES (
    _purchase_id, v_fecha_actual, _fecha_nueva, trim(_motivo),
    NULLIF(trim(COALESCE(_motivo_detalle,'')), ''), auth.uid()
  );

  UPDATE public.purchases
    SET fecha_entrega_comprometida = _fecha_nueva,
        estado_pedido = 'reprogramado'
    WHERE id = _purchase_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.reschedule_pedido(uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_pedido(uuid, date, text, text) TO authenticated;
