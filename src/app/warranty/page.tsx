import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { LookupForm } from "@/components/LookupForm";

export default function WarrantyLookupPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl px-5 py-12 md:px-10">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-solar">
          Authenticity
        </p>
        <h1 className="font-display mt-3 text-5xl md:text-6xl">Find a paddle</h1>
        <p className="mt-3 text-muted">
          Enter the paddle ID from your NFC link or packaging to confirm it’s
          genuine and register warranty.
        </p>
        <div className="surface mt-8 rounded-3xl p-6">
          <LookupForm />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
