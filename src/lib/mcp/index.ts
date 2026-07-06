import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listTendersTool from "./tools/list-tenders";
import listSuppliersTool from "./tools/list-suppliers";
import listPurchasesTool from "./tools/list-purchases";
import listAppointmentsTool from "./tools/list-appointments";
import whoamiTool from "./tools/whoami";

// The OAuth issuer MUST be the direct Supabase host. On publish, SUPABASE_URL
// is rewritten to the `.lovable.cloud` proxy, which mcp-js rejects (RFC 8414
// issuer mismatch). The project ref is the only Supabase value that survives
// publish unchanged.
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "compras-mcp",
  title: "Compras — Agent tools",
  version: "0.1.0",
  instructions:
    "Read-only tools for the Compras app. Use these to inspect tenders, suppliers, purchases and appointments for the signed-in user. All data respects the user's role (admin, compras, proveedor) via database RLS.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    whoamiTool,
    listTendersTool,
    listSuppliersTool,
    listPurchasesTool,
    listAppointmentsTool,
  ],
});
