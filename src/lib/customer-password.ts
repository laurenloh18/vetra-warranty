/** Shared customer password rules (safe for client + server). */
export const MIN_CUSTOMER_PASSWORD_LEN = 8;

/** Point-form criteria shown in signup UI and weak-password errors. */
export const CUSTOMER_PASSWORD_CRITERIA = [
  `At least ${MIN_CUSTOMER_PASSWORD_LEN} characters`,
  "Not a common or easily guessed password (for example: password, password123, 12345678, changeme)",
] as const;

export const CUSTOMER_PASSWORD_ERROR_INTRO =
  "Password does not meet the requirements:";

const BANNED_PASSWORDS = [
  "password",
  "password1",
  "password123",
  "vetra123",
  "vetrawarranty2026!",
  "changeme",
  "12345678",
];

export function formatCustomerPasswordError(): string {
  return [
    CUSTOMER_PASSWORD_ERROR_INTRO,
    ...CUSTOMER_PASSWORD_CRITERIA.map((line) => `• ${line}`),
  ].join("\n");
}

export function validateCustomerPassword(
  password: string,
): { ok: true } | { ok: false; error: string } {
  if (password.length < MIN_CUSTOMER_PASSWORD_LEN) {
    return { ok: false, error: formatCustomerPasswordError() };
  }
  if (BANNED_PASSWORDS.includes(password.toLowerCase())) {
    return { ok: false, error: formatCustomerPasswordError() };
  }
  return { ok: true };
}
