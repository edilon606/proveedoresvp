import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, unauthorized } from "./_supabase";

export default defineTool({
  name: "list_appointments",
  title: "List supplier appointments",
  description: "List supplier appointments visible to the signed-in user, most recent first.",
  inputSchema: {
    estado: z.string().optional().describe("Optional appointment state filter."),
    limit: z.number().int().min(1).max(100).optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ estado, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const supabase = supabaseForUser(ctx);
    let q = supabase
      .from("supplier_appointments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit ?? 25);
    if (estado) q = q.eq("estado", estado);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { appointments: data ?? [] },
    };
  },
});
