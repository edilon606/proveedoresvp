import { supabase } from "@/integrations/supabase/client";

export async function recoverFirstAdminIfNeeded() {
  const { data, error } = await supabase.rpc("recover_first_admin");
  if (error) {
    console.error("Error al validar recuperación del primer administrador:", error.message);
    return;
  }

  const result = data?.[0];
  console.info("Administradores aprobados encontrados:", result?.approved_admins ?? 0);
  if (result?.recovered) {
    console.info("Administrador recuperado automáticamente.");
  }
}
