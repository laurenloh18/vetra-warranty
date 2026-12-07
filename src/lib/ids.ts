import { customAlphabet } from "nanoid";
import {
  BLUE_VARIANT,
  GREY_VARIANT,
  type NebulaVariantKey,
} from "./product";

/** Readable body after the colour digit (no ambiguous 0/O/1/I/L). */
const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const generateBody = customAlphabet(alphabet, 9);

export const PADDLE_ID_PREFIX = "NB-";
/** Legacy factory / preview IDs still resolve in the registry. */
export const LEGACY_PADDLE_ID_PREFIX = "VP-";

/** New Nebula IDs: `NB-1…` Grey / `NB-2…` Blue + 9 body chars. */
const NEBULA_ID_RE =
  /^NB-[12][23456789ABCDEFGHJKMNPQRSTUVWXYZ]{9}$/;
/** Legacy VP / older NB demo shapes still accepted for lookup. */
const LEGACY_ID_RE =
  /^(NB|VP)-[23456789ABCDEFGHJKMNPQRSTUVWXYZ0-9]{9,11}$/;

export function createPaddleId(variant: NebulaVariantKey = "blue"): string {
  const digit =
    variant === "grey" ? GREY_VARIANT.digit : BLUE_VARIANT.digit;
  return `${PADDLE_ID_PREFIX}${digit}${generateBody()}`;
}

export function isValidPaddleIdFormat(id: string): boolean {
  const upper = id.trim().toUpperCase();
  return NEBULA_ID_RE.test(upper) || LEGACY_ID_RE.test(upper);
}

/** Normalize typed/pasted paddle IDs; strip a duplicated prefix from the suffix field. */
export function composePaddleId(suffixOrFull: string): string {
  const cleaned = suffixOrFull.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (
    cleaned.startsWith(PADDLE_ID_PREFIX) ||
    cleaned.startsWith(LEGACY_PADDLE_ID_PREFIX)
  ) {
    return cleaned;
  }
  return `${PADDLE_ID_PREFIX}${cleaned}`;
}
