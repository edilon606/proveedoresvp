import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/my-appointments")({
  head: () => ({ meta: [
    { title: "Envío de muestra — Compras" },
    { name: "description", content: "Seguimiento de muestras físicas y recepción en almacén." },
    { property: "og:title", content: "Envío de muestra — Compras" },
    { property: "og:description", content: "Seguimiento de muestras físicas y recepción en almacén." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/my-samples" }); },
});
