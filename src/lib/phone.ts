// Normalizes Mexican/North American numbers to E.164. Returns null when invalid.
export function normalizePhoneE164(input: string): string | null {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    if (digits.startsWith("52") && digits.length === 12) return `+${digits}`;
    if (digits.startsWith("521") && digits.length === 13) return `+52${digits.slice(3)}`;
    if (digits.startsWith("1") && digits.length === 11) return `+${digits}`;
    return null;
  }
  if (digits.length === 10) return `+52${digits}`;
  if (digits.startsWith("52") && digits.length === 12) return `+${digits}`;
  return null;
}
