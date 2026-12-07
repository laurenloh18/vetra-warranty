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
            {
              "We couldn't find that paddle ID in Vetra's authenticity registry. Please check the ID from your NFC link and try again."
            }
          </p>
          <Link href="/warranty" className="anim-rise-late btn btn-solar scan-cta">
            Try another ID
          </Link>
        </div>
      </main>
    </CustomerShell>
  );
}
