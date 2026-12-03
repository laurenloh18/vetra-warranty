export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line px-5 py-8 text-sm text-muted md:px-10">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p className="font-display text-2xl tracking-wide text-ink">
          Built for greatness.
        </p>
        <p>
          Warranty & authenticity ·{" "}
          <a
            className="underline underline-offset-4"
            href="mailto:support@vetrapickleball.com"
          >
            support@vetrapickleball.com
          </a>
        </p>
      </div>
    </footer>
  );
}
