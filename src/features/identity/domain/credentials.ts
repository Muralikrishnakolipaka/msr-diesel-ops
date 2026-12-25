/** Ten-digit Indian mobile number, stored as +91XXXXXXXXXX. Returns null if it is not one. */
export function normalizeMobile(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export const placeholderEmail = (mobile: string) => `${mobile.slice(1)}@mobile.invalid`;

// No look-alike characters: this is read aloud or copied by hand.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function temporaryPassword(randomBytes: (length: number) => Uint8Array): string {
  const characters = [...randomBytes(12)].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
  return characters.match(/.{4}/g)!.join("-");
}
