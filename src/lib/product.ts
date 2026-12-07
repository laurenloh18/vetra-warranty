import type { Paddle } from "./types";

/** Factory product name for the Dec 2026 batch. */
export const NEBULA_PRODUCT = "Project Nebula";

export type NebulaVariantKey = "grey" | "blue";

export type NebulaVariant = {
  key: NebulaVariantKey;
  /** Digit immediately after `NB-` in the paddle ID. */
  digit: "1" | "2";
  colour: "Grey" | "Blue";
  core: "MPP Nova Core" | "EPP Nova Core";
  /** Exact customer-facing label. */
  label: string;
};

export const NEBULA_VARIANTS: Record<NebulaVariantKey, NebulaVariant> = {
  grey: {
    key: "grey",
    digit: "1",
    colour: "Grey",
    core: "MPP Nova Core",
    label: "Project Nebula · MPP Nova Core · Grey",
  },
  blue: {
    key: "blue",
    digit: "2",
    colour: "Blue",
    core: "EPP Nova Core",
    label: "Project Nebula · EPP Nova Core · Blue",
  },
};

export const GREY_VARIANT = NEBULA_VARIANTS.grey;
export const BLUE_VARIANT = NEBULA_VARIANTS.blue;

/** Map ID colour digit (or stored columns) → variant. */
export function variantFromPaddleId(id: string): NebulaVariant | null {
  const upper = id.trim().toUpperCase();
  if (upper.startsWith("NB-1")) return GREY_VARIANT;
  if (upper.startsWith("NB-2")) return BLUE_VARIANT;
  return null;
}

export function variantFromStored(paddle: {
  colour?: string | null;
  core?: string | null;
  product?: string | null;
  id: string;
}): NebulaVariant | null {
  const colour = (paddle.colour || "").trim().toLowerCase();
  if (colour === "grey") return GREY_VARIANT;
  if (colour === "blue") return BLUE_VARIANT;
  return variantFromPaddleId(paddle.id);
}

/** Exact customer/staff product line, or null when unknown. */
export function paddleProductLabel(
  paddle: Pick<Paddle, "id" | "product" | "colour" | "core">,
): string | null {
  const variant = variantFromStored(paddle);
  if (variant) return variant.label;
  if (paddle.product && paddle.core && paddle.colour) {
    return `${paddle.product} · ${paddle.core} · ${paddle.colour}`;
  }
  return null;
}
