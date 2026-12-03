import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { batchStats } from "@/lib/paddles";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stats = await batchStats();

  return (
    <>
      <div className="hero-band min-h-[78vh]">
        <SiteHeader tone="dark" />
        <main className="mx-auto flex max-w-5xl flex-col px-5 pb-16 pt-10 md:px-10 md:pt-16">
          <p className="anim-rise text-sm font-semibold uppercase tracking-[0.22em] text-solar">
            Warranty NFC
          </p>
          <h1 className="anim-rise-delay font-display mt-4 max-w-3xl text-6xl leading-[0.92] md:text-8xl">
            Vetra
          </h1>
          <p className="anim-rise-late mt-5 max-w-xl text-lg text-white/75 md:text-xl">
            Scan your paddle’s NFC chip to confirm authenticity and activate a
            6-month warranty from your purchase date.
          </p>
          <div className="anim-rise-late mt-10 flex flex-wrap gap-3">
            <Link href="/warranty" className="btn btn-solar">
              Look up a paddle
            </Link>
            <Link href="/staff" className="btn btn-ghost border-white/25 text-white">
              Staff portal
            </Link>
          </div>
          {stats ? (
            <p className="anim-rise-late mt-12 text-sm text-white/55">
              Factory batch ready: {stats.paddle_count.toLocaleString()} unique
              IDs · {stats.registered} registered
            </p>
          ) : null}
        </main>
      </div>
      <section className="mx-auto grid max-w-5xl gap-8 px-5 py-14 md:grid-cols-3 md:px-10">
        {[
          {
            title: "Genuine",
            body: "Every chip maps to a unique Vetra paddle ID programmed at the factory.",
          },
          {
            title: "Register",
            body: "Pick your purchase country, authorized retailer, and upload your receipt.",
          },
          {
            title: "Protected",
            body: "Warranty soft-activates for 6 months from the purchase date on successful registration.",
          },
        ].map((item) => (
          <div key={item.title}>
            <h2 className="font-display text-3xl">{item.title}</h2>
            <p className="mt-2 text-muted">{item.body}</p>
          </div>
        ))}
      </section>
      <SiteFooter />
    </>
  );
}
