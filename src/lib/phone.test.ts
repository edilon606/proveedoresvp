import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { normalizePhoneE164 } from "./phone";

describe("normalizePhoneE164", () => {
  test("10 dígitos se toman como México", () => strictEqual(normalizePhoneE164("55 3033 4515"), "+525530334515"));
  test("acepta +52 con espacios", () => strictEqual(normalizePhoneE164("+52 (55) 3033-4515"), "+525530334515"));
  test("quita el 1 antiguo de celulares mexicanos", () => strictEqual(normalizePhoneE164("+521 55 3033 4515"), "+525530334515"));
  test("acepta Estados Unidos/Canadá", () => strictEqual(normalizePhoneE164("+1 415 555 0100"), "+14155550100"));
  test("rechaza números incompletos", () => strictEqual(normalizePhoneE164("5530"), null));
  test("rechaza otros países", () => strictEqual(normalizePhoneE164("+44 20 7946 0958"), null));
});
