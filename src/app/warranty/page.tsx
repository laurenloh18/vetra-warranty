import { CustomerShell } from "@/components/CustomerShell";
import { LookupForm } from "@/components/LookupForm";

export default function WarrantyLookupPage() {
  return (
    <CustomerShell>
      <main className="scan-stage" style={{ justifyContent: "center" }}>
        <div className="scan-hero" style={{ minHeight: "auto", paddingTop: "2rem" }}>
          <p className="anim-rise text-sm font-semibold uppercase tracking-[0.22em] text-solar">
            Authenticity
          </p>
          <h1 className="anim-rise-delay font-display scan-headline" style={{ fontSize: "clamp(2.5rem, 10vw, 3.75rem)" }}>
            Find a paddle
          </h1>
          <p className="anim-rise-late scan-genuine">
            Enter the paddle ID from your NFC link or packaging to confirm it’s
            genuine and register warranty.
          </p>
        </div>
        <div className="scan-panel anim-rise-late">
          <LookupForm />
        </div>
      </main>
    </CustomerShell>
  );
}
