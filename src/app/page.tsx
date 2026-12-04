import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function HomePage() {
  return (
    <div className="home-quiet">
      <SiteHeader tone="dark" showNav={false} />
      <main className="home-quiet__main">
        <h1 className="anim-rise-delay font-display">
          Verify and Register your paddle
        </h1>
        <p className="anim-rise-late home-quiet__lede">
          Tap your paddle’s NFC chip to confirm it’s authenticity, then register
          a 6-month warranty from your purchase date.
        </p>
        <div className="anim-rise-late home-quiet__actions">
          <Link href="/warranty" className="btn btn-solar">
            Find your paddle
          </Link>
          <a
            href="https://vetrapickleball.com"
            className="btn btn-ghost border-white/20 text-white"
          >
            Shop Vetra
          </a>
        </div>
      </main>
      <SiteFooter tone="dark" />
    </div>
  );
}
