import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function WarrantyNotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-xl px-5 py-16 text-center md:px-10">
        <h1 className="font-display text-5xl">ID not recognized</h1>
        <p className="mt-3 text-muted">
          That paddle ID is not in Vetra’s authenticity registry. Double-check
          the NFC link or packaging code.
        </p>
        <Link href="/warranty" className="btn btn-solar mt-8 inline-flex">
          Try another ID
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
