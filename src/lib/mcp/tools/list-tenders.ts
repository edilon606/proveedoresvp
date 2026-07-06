import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, unauthorized } from "./_supabase";

export default defineTool({
  name: "list_tenders",
  title: "List tenders",
  description:
    "List tenders visible to the signed-in user. Optionally filter by state (abierta, adjudicada, cerrada).",
  inputSchema: {
    estado: z.string().optional().describe("Optional state filter (e.g. 'abierta')."),
    limit: z.number().int().min(1).max(100).optional().describe("Max rows to return (default 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ estado, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const supabase = supabaseForUser(ctx);
    let q = supabase
      .from("tenders")
      .select("id,estado,cantidad,unidad,fecha_limite,category_id,material_id,comentarios,created_at,awarded_at")
      .order("created_at", { ascending: false })
      .limit(limit ?? 25);
    if (estado) q = q.eq("estado", estado);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { tenders: data ?? [] },
    };
  },
});
