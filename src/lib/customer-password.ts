/** Shared customer password rules (safe for client + server). */
export const MIN_CUSTOMER_PASSWORD_LEN = 8;

export const CUSTOMER_PASSWORD_RULES = `Password must be at least ${MIN_CUSTOMER_PASSWORD_LEN} characters and must not be a common password (for example: password, password123, 12345678, changeme).`;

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
    return { ok: false, error: CUSTOMER_PASSWORD_RULES };
  }
  if (BANNED_PASSWORDS.includes(password.toLowerCase())) {
    return { ok: false, error: CUSTOMER_PASSWORD_RULES };
  }
  return { ok: true };
}
