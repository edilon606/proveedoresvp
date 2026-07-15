# Módulo Pedidos, Recepción y Facturación

## Alcance

Reemplaza la etiqueta "Compras" por "Pedidos" y agrega un flujo completo de ciclo de vida sobre la tabla existente `purchases`: fecha comprometida de entrega, reprogramaciones con motivo, recepción confirmada, subida obligatoria de factura, bloqueo por combinación producto+proveedor sin factura, e historial permanente. No se toca ningún otro módulo.

## Cambios en base de datos (migración)

Nuevo tipo enum `purchase_status` con valores: `pendiente_entrega`, `reprogramado`, `entregado`, `facturado`.

Nuevas columnas en `public.purchases`:
- `estado_pedido purchase_status NOT NULL DEFAULT 'facturado'` — pedidos existentes se marcan como `facturado` para no romper el histórico.
- `fecha_entrega_comprometida date` — fecha comprometida vigente.
- `fecha_entrega_original date` — primera fecha comprometida (nunca se modifica).
- `fecha_entrega_real date` — cuándo se confirmó la recepción.
- `received_by uuid`, `received_at timestamptz` — quién y cuándo confirmó recepción.
- `factura_uploaded_at timestamptz`, `factura_uploaded_by uuid` — cuándo y quién subió la factura.

Nueva tabla `public.purchase_reschedules` para el historial de reprogramaciones:
- `purchase_id`, `fecha_anterior`, `fecha_nueva`, `motivo`, `motivo_detalle`, `created_by`, `created_at`.
- RLS: SELECT/INSERT solo Admin o Compras. Nunca UPDATE/DELETE (historial inmutable).

Función RPC `create_pedido(...)` que valida la regla de bloqueo (mismo material + supplier con `estado_pedido <> 'facturado'`) y valida que el proveedor esté `aprobado`. Función RPC `reschedule_pedido(...)` que registra la reprogramación y actualiza `fecha_entrega_comprometida` y `estado_pedido='reprogramado'`. Función RPC `confirm_pedido_delivery(...)` para marcar entregado. Función RPC `upload_pedido_factura(...)` para marcar facturado.

## Cambios en frontend

Renombro etiquetas visibles "Compras" → "Pedidos" en:
- Sidebar (`src/routes/_authenticated.tsx`)
- Encabezado y meta del documento (`src/routes/__root.tsx`)
- Página del módulo (`src/routes/_authenticated.purchases.tsx`)

La ruta `/purchases` se mantiene igual (no se toca navegación). Solo cambian etiquetas y contenido del módulo.

En la página de pedidos:
- Nueva sección "Pendientes de Recepción" arriba del historial: lista pedidos cuya `fecha_entrega_comprometida <= hoy` y `estado_pedido ∈ (pendiente_entrega, reprogramado)`. Botón "Registrar recepción" abre modal con la pregunta obligatoria "¿El proveedor entregó en la fecha comprometida?" (Sí / No).
  - Si "No": pide nueva fecha comprometida + motivo (lista + campo opcional) y llama `reschedule_pedido`.
  - Si "Sí": llama `confirm_pedido_delivery`, cambia estado a `entregado` y abre inmediatamente el diálogo de factura.
- Diálogo "Nueva Pedido": campos según spec (producto, proveedor, cantidad, unidad, precio unitario, total calculado, fecha del pedido, fecha comprometida de entrega, observaciones). Solo lista proveedores con `estado='aprobado'`. Al guardar llama `create_pedido`, que devuelve error legible si aplica la regla de bloqueo.
- Diálogo "Registrar factura": permite subir PDF/JPG/PNG y llama `upload_pedido_factura`. Sin factura no se puede cerrar; el estado pasa a `facturado`.
- Columna de estado con badges en la tabla (Pendiente de entrega / Reprogramado / Entregado / Facturado).
- Nueva columna "Fecha comprometida" y modal "Historial del pedido" con las reprogramaciones y usuarios que participaron.

## Restricciones respetadas

- No se modifica login, registro, licitaciones, cotizaciones, proveedores, agenda de citas, dashboard, historial de licitaciones ni flujo de aprobación.
- No se elimina ni renombra ninguna funcionalidad existente del módulo. Registros previos se marcan como `facturado` para preservar el histórico.
- Los pedidos existentes (previamente "compras") siguen visibles en el historial con estado `facturado`.
