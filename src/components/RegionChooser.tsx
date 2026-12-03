"use client";

import { REGION_BUTTONS } from "@/lib/region-sites";

export function RegionChooser({
  onSelectMalaysia,
}: {
  onSelectMalaysia: () => void;
}) {
  return (
    <section id="region" className="scan-panel anim-rise-late">
      <h2 className="font-display scan-panel__title">Choose your region</h2>
      <p className="scan-panel__lede">
        Malaysia registers on this page. Other regions open that country’s Vetra
        warranty site.
      </p>
      <div className="region-grid" role="list">
        {REGION_BUTTONS.map((region) =>
          region.external ? (
            <a
              key={region.code}
              role="listitem"
              className="region-btn"
              href={region.href}
              {...(region.href !== "#"
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              title={
                region.href === "#"
                  ? `TODO: set NEXT_PUBLIC_REGION_SITE_${region.code}`
                  : `Open ${region.label} site`
              }
            >
              {region.label}
            </a>
          ) : (
            <button
              key={region.code}
              type="button"
              role="listitem"
              className="region-btn region-btn--local"
              onClick={onSelectMalaysia}
            >
              {region.label}
            </button>
          ),
        )}
      </div>
    </section>
  );
}
