export type SampleState = "pendiente_envio" | "enviada" | "recibida";

export function canReceiveSamples(role: string | undefined, status: string | undefined) {
  return status === "aprobado" && (role === "admin" || role === "compras");
}

export function validateSamplePhoto(file: { type: string; size: number } | null): string | null {
  if (!file) return "Debes cargar una fotografía de la muestra";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "La fotografía debe ser JPG, PNG o WEBP";
  if (file.size === 0 || file.size > 10 * 1024 * 1024) return "La fotografía debe pesar entre 1 byte y 10 MB";
  return null;
}

export function sampleReadyForAward(state: SampleState | undefined) {
  return state === "recibida";
}

export const SAMPLE_LABELS: Record<SampleState, string> = {
  pendiente_envio: "Muestra pendiente de envío",
  enviada: "Muestra enviada / Pendiente de recepción",
  recibida: "Muestra recibida",
};