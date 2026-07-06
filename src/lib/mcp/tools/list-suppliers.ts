import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, unauthorized } from "./_supabase";

export default defineTool({
  name: "list_suppliers",
  title: "List suppliers",
  description:
    "List supplier profiles visible to the signed-in user (admin/compras see all approved suppliers; RLS enforces).",
  inputSchema: {
    search: z.string().optional().describe("Optional case-insensitive match against company name (empresa)."),
    limit: z.number().int().min(1).max(100).optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ search, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthorized();
    const supabase = supabaseForUser(ctx);
    let q = supabase
      .from("profiles")
      .select("id,nombre,apellido,email,empresa,telefono,rfc,estado")
      .eq("rol", "proveedor")
      .order("empresa", { ascending: true })
      .limit(limit ?? 25);
    if (search) q = q.ilike("empresa", `%${search}%`);
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { suppliers: data ?? [] },
    };
  },
});
