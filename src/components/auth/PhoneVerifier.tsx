import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizePhoneE164 } from "@/lib/phone";
import { checkPhoneCode, sendPhoneCode } from "@/lib/phone-verification.functions";

const RESEND_SECONDS = 60;

export function PhoneVerifier({ onVerified, verified }: { onVerified: (token: string | null, phone: string) => void; verified: boolean }) {
  const send = useServerFn(sendPhoneCode);
  const check = useServerFn(checkPhoneCode);
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const doSend = async () => {
    const e164 = normalizePhoneE164(phone);
    if (!e164) { toast.error("Escribe un celular válido de 10 dígitos (México) o con lada internacional +52 / +1."); return; }
    setBusy(true);
    try {
      const r = await send({ data: { phone: e164 } });
      if (!r.ok) { toast.error(r.error); return; }
      setSentTo(e164); setCode(""); setCooldown(RESEND_SECONDS);
      toast.success("Te enviamos un código por SMS.");
    } catch { toast.error("No fue posible enviar el código."); }
    finally { setBusy(false); }
  };

  const doCheck = async () => {
    if (!sentTo || !/^\d{6}$/.test(code)) { toast.error("Escribe el código de 6 dígitos."); return; }
    setBusy(true);
    try {
      const r = await check({ data: { phone: sentTo, code } });
      if (!r.ok) { toast.error(r.error); return; }
      onVerified(r.token, sentTo);
      toast.success("Celular verificado");
    } catch { toast.error("No fue posible validar el código."); }
    finally { setBusy(false); }
  };

  if (verified && sentTo) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" /> Celular {sentTo} verificado
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="space-y-1.5">
        <Label htmlFor="cel">Teléfono celular *</Label>
        <div className="flex gap-2">
          <Input id="cel" inputMode="tel" placeholder="55 1234 5678" value={phone}
            onChange={(e) => { setPhone(e.target.value); if (sentTo) { setSentTo(null); onVerified(null, ""); } }} />
          <Button type="button" variant="secondary" onClick={doSend} disabled={busy || cooldown > 0} className="shrink-0">
            {cooldown > 0 ? `Reenviar (${cooldown}s)` : sentTo ? "Reenviar código" : "Enviar código de verificación"}
          </Button>
        </div>
      </div>
      {sentTo && (
        <div className="space-y-1.5">
          <Label htmlFor="otp">Código recibido</Label>
          <div className="flex gap-2">
            <Input id="otp" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
            <Button type="button" onClick={doCheck} disabled={busy || code.length !== 6} className="shrink-0">Verificar</Button>
          </div>
          <p className="text-xs text-muted-foreground">El código vence en 10 minutos y tiene intentos limitados.</p>
        </div>
      )}
    </div>
  );
}
