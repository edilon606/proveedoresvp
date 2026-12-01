import { createFileRoute } from "@tanstack/react-router";
import { SampleProcess } from "@/components/samples/SampleProcess";
export const Route = createFileRoute("/_authenticated/my-samples")({
  head: () => ({ meta: [
    { title: "Envío de muestra — Compras" },
    { name: "description", content: "Envío de muestras con fotografía y seguimiento de recepción física." },
    { property: "og:title", content: "Envío de muestra — Compras" },
    { property: "og:description", content: "Envío de muestras con fotografía y seguimiento de recepción física." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SampleProcess,
});