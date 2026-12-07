import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export function CustomerShell({
  children,
  footer = true,
}: {
  children: React.ReactNode;
  footer?: boolean;
}) {
  return (
    <div className="customer-shell">
      <div className="customer-shell__glow" aria-hidden />
      <SiteHeader tone="dark" layout="scan" />
      {children}
      {footer ? <SiteFooter tone="dark" /> : null}
    </div>
  );
}
