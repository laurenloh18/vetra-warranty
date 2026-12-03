import Link from "next/link";
import { AuthenticityMark } from "@/components/AuthenticityMark";
import { CustomerShell } from "@/components/CustomerShell";

export default function WarrantyNotFound() {
  return (
    <CustomerShell>
      <main className="scan-stage">
        <div className="scan-hero">
          <AuthenticityMark variant="danger" />
          <h1 className="anim-rise-delay font-display scan-headline">
            ID not recognized
          </h1>
          <p className="anim-rise-late scan-genuine">
            That paddle ID is not in Vetra’s authenticity registry. Double-check
            the NFC link or packaging code.
          </p>
          <Link href="/warranty" className="anim-rise-late btn btn-solar scan-cta">
            Try another ID
          </Link>
        </div>
      </main>
    </CustomerShell>
  );
}
