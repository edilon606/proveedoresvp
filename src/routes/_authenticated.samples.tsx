import { createFileRoute } from "@tanstack/react-router";
import { SampleProcess } from "@/components/samples/SampleProcess";
export const Route = createFileRoute("/_authenticated/samples")({
  head: () => ({ meta: [
    { title: "Almacén de recepción — Compras" },
    { name: "description", content: "Muestras físicas pendientes de recepción y confirmaciones del almacén." },
    { property: "og:title", content: "Almacén de recepción — Compras" },
    { property: "og:description", content: "Muestras físicas pendientes de recepción y confirmaciones del almacén." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SampleProcess,
});