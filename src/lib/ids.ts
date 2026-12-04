import { customAlphabet } from "nanoid";

/** Readable paddle IDs: NB- + 10 chars (no ambiguous 0/O/1/I/L). */
const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const generate = customAlphabet(alphabet, 10);

export const PADDLE_ID_PREFIX = "NB-";
/** Legacy factory / preview IDs still resolve in the registry. */
export const LEGACY_PADDLE_ID_PREFIX = "VP-";

export function createPaddleId(): string {
  return `${PADDLE_ID_PREFIX}${generate()}`;
}

export function isValidPaddleIdFormat(id: string): boolean {
  return /^(NB|VP)-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/.test(id);
}

/** Normalize typed/pasted paddle IDs; strip a duplicated prefix from the suffix field. */
export function composePaddleId(suffixOrFull: string): string {
  const cleaned = suffixOrFull.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith(PADDLE_ID_PREFIX) || cleaned.startsWith(LEGACY_PADDLE_ID_PREFIX)) {
    return cleaned;
  }
  return `${PADDLE_ID_PREFIX}${cleaned}`;
}
