import type { CountryCode } from "@/lib/types";

/**
 * External warranty / country sites for non-Malaysia regions.
 *
 * TODO (Lauren): replace every `#` with the real regional site URL.
 * Optional env overrides (no rebuild of the map required once set at deploy):
 *   NEXT_PUBLIC_REGION_SITE_JP
 *   NEXT_PUBLIC_REGION_SITE_PH
 *   NEXT_PUBLIC_REGION_SITE_CN
 *   NEXT_PUBLIC_REGION_SITE_US
 *
 * Malaysia (`MY`) stays on this warranty app — no external redirect.
 */
export const REGION_EXTERNAL_SITES: Record<
  Exclude<CountryCode, "MY">,
  string
> = {
  JP: process.env.NEXT_PUBLIC_REGION_SITE_JP?.trim() || "#", // TODO: Japan warranty site
  PH: process.env.NEXT_PUBLIC_REGION_SITE_PH?.trim() || "#", // TODO: Philippines warranty site
  CN: process.env.NEXT_PUBLIC_REGION_SITE_CN?.trim() || "#", // TODO: Greater China warranty site
  US: process.env.NEXT_PUBLIC_REGION_SITE_US?.trim() || "#", // TODO: United States warranty site
};

export type RegionButton = {
  code: CountryCode;
  label: string;
  /** Local Malaysia registration anchor, or external site URL. */
  href: string;
  external: boolean;
};

export const REGION_BUTTONS: RegionButton[] = [
  { code: "MY", label: "Malaysia", href: "#register", external: false },
  {
    code: "JP",
    label: "Japan",
    href: REGION_EXTERNAL_SITES.JP,
    external: true,
  },
  {
    code: "PH",
    label: "Philippines",
    href: REGION_EXTERNAL_SITES.PH,
    external: true,
  },
  {
    code: "CN",
    label: "Greater China",
    href: REGION_EXTERNAL_SITES.CN,
    external: true,
  },
  {
    code: "US",
    label: "United States",
    href: REGION_EXTERNAL_SITES.US,
    external: true,
  },
];
