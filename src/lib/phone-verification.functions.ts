import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizePhoneE164 } from "./phone";
import { checkSmsCode, sendSmsCode } from "./phone-verification.server";

const phoneSchema = z.string().max(30).transform((v, ctx) => {
  const p = normalizePhoneE164(v);
  if (!p) { ctx.addIssue({ code: "custom", message: "Número inválido" }); return z.NEVER; }
  return p;
});

export const sendPhoneCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ phone: phoneSchema }).parse(d))
  .handler(async ({ data }) => sendSmsCode(data.phone));

export const checkPhoneCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ data }) => checkSmsCode(data.phone, data.code));
