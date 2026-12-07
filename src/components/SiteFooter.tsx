import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/contact";

export function SiteFooter({
  tone = "light",
}: {
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <footer
      className={`mt-auto border-t px-5 py-8 text-sm md:px-10 ${
        dark
          ? "border-white/10 text-white/45"
          : "border-line text-muted"
      }`}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p
          className={`font-display text-2xl tracking-wide ${
            dark ? "text-white/80" : "text-ink"
          }`}
        >
          Built for greatness.
        </p>
        <p>
          Warranty & authenticity ·{" "}
          <a
            className="underline underline-offset-4"
            href={SUPPORT_MAILTO}
          >
            {SUPPORT_EMAIL}
          </a>
        </p>
      </div>
    </footer>
  );
}
