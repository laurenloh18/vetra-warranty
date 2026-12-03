import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { batchStats } from "@/lib/paddles";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stats = await batchStats();

  return (
    <div className="home-quiet">
      <SiteHeader tone="dark" />
      <main className="home-quiet__main">
        <p className="anim-rise text-sm font-semibold uppercase tracking-[0.22em] text-solar">
          Warranty NFC
        </p>
        <h1 className="anim-rise-delay font-display">Vetra</h1>
        <p className="anim-rise-late home-quiet__lede">
          Tap your paddle’s NFC chip to confirm it’s genuine, then register a
          6-month warranty from your purchase date.
        </p>
        <div className="anim-rise-late home-quiet__actions">
          <Link href="/warranty" className="btn btn-solar">
            Look up a paddle
          </Link>
          <a
            href="https://vetrapickleball.com"
            className="btn btn-ghost border-white/20 text-white"
          >
            Shop Vetra
          </a>
        </div>
        {stats ? (
          <p className="anim-rise-late home-quiet__meta">
            {stats.paddle_count.toLocaleString()} factory IDs ready ·{" "}
            {stats.registered} registered
          </p>
        ) : null}
      </main>
      <SiteFooter tone="dark" />
    </div>
  );
}
