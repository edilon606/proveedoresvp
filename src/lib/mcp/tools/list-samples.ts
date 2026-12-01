import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, unauthorized } from "./_supabase";

export default defineTool({
  name: "list_samples",
  title: "List physical samples",
  description: "List sample shipments and confirmed warehouse receipts visible to the signed-in user.",
  inputSchema: {
    estado: z.enum(["pendiente_envio", "enviada", "recibida"]).optional().describe("Optional sample state filter."),
    limit: z.number().int().min(1).max(100).optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ estado, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const client = supabaseForUser(ctx);
    let query = client.from("tender_samples").select("*").order("created_at", { ascending: false }).limit(limit ?? 25);
    if (estado) query = query.eq("estado", estado);
    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: { samples: data ?? [] } };
  },
});