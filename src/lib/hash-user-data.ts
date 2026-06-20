// SHA-256 hashing for Meta CAPI user_data (Advanced Matching)
// Meta requires lowercased/trimmed, then SHA-256 hex.

async function sha256Hex(input: string): Promise<string> {
  const buf = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function normalizePhone(phone: string): string {
  // Strip non-digits. Add Kuwait country code 965 if missing and 8 digits.
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 8) return `965${digits}`;
  return digits;
}

export interface HashedUserData {
  ph?: string;
  em?: string;
  fn?: string;
  ln?: string;
  country?: string;
}

export async function buildHashedUserData(input: {
  phone?: string;
  email?: string;
  fullName?: string;
  country?: string;
}): Promise<HashedUserData> {
  const out: HashedUserData = {};
  if (input.phone) {
    const norm = normalizePhone(input.phone);
    if (norm) out.ph = await sha256Hex(norm);
  }
  if (input.email) {
    out.em = await sha256Hex(input.email.trim().toLowerCase());
  }
  if (input.fullName) {
    const parts = input.fullName.trim().toLowerCase().split(/\s+/);
    if (parts[0]) out.fn = await sha256Hex(parts[0]);
    if (parts.length > 1) out.ln = await sha256Hex(parts[parts.length - 1]);
  }
  if (input.country) {
    out.country = await sha256Hex(input.country.trim().toLowerCase());
  }
  return out;
}
