/** Shared customer password rules (safe for client + server). */
export const MIN_CUSTOMER_PASSWORD_LEN = 8;

/** Customer-facing help copy (signup UI). */
export const CUSTOMER_PASSWORD_HELP = `Password must be at least ${MIN_CUSTOMER_PASSWORD_LEN} characters.`;

const BANNED_PASSWORDS = [
  "password",
  "password1",
  "password123",
  "vetra123",
  "vetrawarranty2026!",
  "changeme",
  "12345678",
];

export function validateCustomerPassword(
  password: string,
): { ok: true } | { ok: false; error: string } {
  if (password.length < MIN_CUSTOMER_PASSWORD_LEN) {
    return { ok: false, error: CUSTOMER_PASSWORD_HELP };
  }
  if (BANNED_PASSWORDS.includes(password.toLowerCase())) {
    return { ok: false, error: "Choose a stronger password." };
  }
  return { ok: true };
}
