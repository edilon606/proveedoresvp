export type RequirementType = "texto" | "numero" | "booleano" | "lista" | "archivo" | "fecha";

export const REQ_TYPE_LABEL: Record<RequirementType, string> = {
  texto: "Texto",
  numero: "Número",
  booleano: "Sí / No",
  lista: "Lista desplegable",
  archivo: "Archivo obligatorio",
  fecha: "Fecha",
};
