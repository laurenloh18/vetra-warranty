import bcrypt from "bcryptjs";

/** Real bcrypt hash of an unused password — keeps missing-user timing honest. */
const DUMMY_HASH =
  "$2b$10$FR74oeH8ObI7D1KXNMh.P.dn9rLJkGoJXx47fMXJeX6UoDodPGTY.";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Always runs bcrypt.compare to keep timing closer for unknown emails. */
export async function verifyPasswordOrDummy(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  const valid = await bcrypt.compare(password, hash || DUMMY_HASH);
  return Boolean(hash) && valid;
}
