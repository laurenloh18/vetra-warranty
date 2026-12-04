/** Shared customer password rules (safe for client + server). */
export const MIN_CUSTOMER_PASSWORD_LEN = 8;

/** Point-form criteria shown in signup UI and weak-password errors. */
export const CUSTOMER_PASSWORD_CRITERIA = [
  `At least ${MIN_CUSTOMER_PASSWORD_LEN} characters`,
  "At least 1 uppercase letter",
  "At least 1 lowercase letter",
  "At least 1 number",
  "At least 1 special character (e.g. !@#$%^&*)",
] as const;

export const CUSTOMER_PASSWORD_ERROR_INTRO =
  "Password does not meet the requirements:";

export function formatCustomerPasswordError(): string {
  return [
    CUSTOMER_PASSWORD_ERROR_INTRO,
    ...CUSTOMER_PASSWORD_CRITERIA.map((line) => `• ${line}`),
  ].join("\n");
}

export function validateCustomerPassword(
  password: string,
): { ok: true } | { ok: false; error: string } {
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  if (
    password.length < MIN_CUSTOMER_PASSWORD_LEN ||
    !hasUpper ||
    !hasLower ||
    !hasNumber ||
    !hasSpecial
  ) {
    return { ok: false, error: formatCustomerPasswordError() };
  }
  return { ok: true };
}
