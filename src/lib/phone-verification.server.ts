import { createHash, randomBytes } from "node:crypto";

const GATEWAY = "https://connector-gateway.lovable.dev/twilio";

function creds() {
  const lovable = process.env.LOVABLE_API_KEY;
  const twilio = process.env.TWILIO_API_KEY;
  const service = process.env.TWILIO_VERIFY_SERVICE_SID;
  if (!lovable || !twilio || !service) throw new Error("SMS no configurado");
  return { lovable, twilio, service };
}

async function verifyCall(path: string, body: Record<string, string>) {
  const c = creds();
  const res = await fetch(`${GATEWAY}/verify/v2/Services/${c.service}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.lovable}`,
      "X-Connection-Api-Key": c.twilio,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, json, text };
}

export async function sendSmsCode(phone: string) {
  const r = await verifyCall("Verifications", { To: phone, Channel: "sms", Locale: "es" });
  if (!r.ok) {
    console.error(`Twilio send failed [${r.status}]: ${r.text}`);
    if (r.status === 429 || r.json.code === 60203) return { ok: false as const, error: "Demasiados intentos. Espera unos minutos antes de pedir otro código." };
    return { ok: false as const, error: "No fue posible enviar el código. Revisa el número e inténtalo de nuevo." };
  }
  return { ok: true as const };
}

export async function checkSmsCode(phone: string, code: string) {
  const r = await verifyCall("VerificationCheck", { To: phone, Code: code });
  if (!r.ok) {
    console.error(`Twilio check failed [${r.status}]: ${r.text}`);
    if (r.status === 404) return { ok: false as const, error: "El código expiró o se agotaron los intentos. Solicita uno nuevo." };
    if (r.status === 429 || r.json.code === 60202) return { ok: false as const, error: "Demasiados intentos. Solicita un código nuevo." };
    return { ok: false as const, error: "No fue posible validar el código." };
  }
  if (r.json.status !== "approved") return { ok: false as const, error: "Código incorrecto." };

  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.rpc("issue_phone_token", { _token_hash: hash, _phone: phone });
  if (error) {
    console.error("issue_phone_token failed", error);
    return { ok: false as const, error: "No fue posible completar la verificación." };
  }
  return { ok: true as const, token };
}
