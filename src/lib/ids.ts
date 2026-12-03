import { customAlphabet } from "nanoid";

/** Readable paddle IDs: VP- + 10 chars (no ambiguous 0/O/1/I/L). */
const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const generate = customAlphabet(alphabet, 10);

export function createPaddleId(): string {
  return `VP-${generate()}`;
}

export function isValidPaddleIdFormat(id: string): boolean {
  return /^VP-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/.test(id);
}
