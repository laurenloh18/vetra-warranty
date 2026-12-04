import Link from "next/link";

const LOGO =
  "https://vetrapickleball.com/cdn/shop/files/Vetra_logo_black_.ai.png?v=1757489799&width=600";

export function SiteHeader({
  tone = "light",
  layout = "default",
  showNav = true,
}: {
  tone?: "light" | "dark";
  layout?: "default" | "scan";
  /** When false, hide Shop / Staff links (customer home). */
  showNav?: boolean;
}) {
  const dark = tone === "dark";
  const scan = layout === "scan";

  if (scan) {
    return (
      <header className="relative z-10 flex items-center justify-center px-5 pb-2 pt-6 md:px-10">
        <Link href="/" className="flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={LOGO}
            alt="Vetra"
            className="h-12 w-auto brightness-0 invert md:h-14"
          />
          <span className="sr-only">Vetra Pickleball</span>
        </Link>
      </header>
    );
  }

  return (
    <header
      className={`flex items-center gap-4 px-5 py-5 md:px-10 ${
        showNav ? "justify-between" : "justify-center"
      } ${dark ? "text-white" : "text-ink"}`}
    >
      <Link href="/" className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LOGO}
          alt="Vetra"
          className={`h-11 w-auto md:h-[3.25rem] ${dark ? "brightness-0 invert" : ""}`}
        />
        <span className="sr-only">Vetra Pickleball</span>
      </Link>
      {showNav ? (
        <nav className="flex items-center gap-4 text-sm font-semibold tracking-wide">
          <a
            href="https://vetrapickleball.com"
            className="opacity-70 transition hover:opacity-100"
          >
            Shop
          </a>
          <Link
            href="/staff"
            className="opacity-70 transition hover:opacity-100"
          >
            Staff
          </Link>
        </nav>
      ) : null}
    </header>
  );
}
