import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({ meta: [
    { title: "Almacén de recepción — Compras" },
    { name: "description", content: "Seguimiento de muestras físicas y recepción en almacén." },
    { property: "og:title", content: "Almacén de recepción — Compras" },
    { property: "og:description", content: "Seguimiento de muestras físicas y recepción en almacén." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/samples" }); },
});
