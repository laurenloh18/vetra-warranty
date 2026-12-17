import Link from "next/link";
import { getStaffSession } from "@/lib/auth";
import { StaffLogoutButton } from "@/components/StaffActions";

export const dynamic = "force-dynamic";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getStaffSession();

  return (
    <div className="min-h-screen">
      {session ? (
        <div className="border-b border-line bg-white/40 px-5 py-3 md:px-10">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <nav className="flex flex-wrap gap-4 text-sm font-semibold">
              <Link href="/staff">Dashboard</Link>
              <Link href="/staff/registrations">Registrations</Link>
              <Link href="/staff/claims">Claims</Link>
              <Link href="/staff/factory">Factory export</Link>
              <Link href="/">Public site</Link>
            </nav>
            <div className="flex items-center gap-4 text-sm">
              <span className="text-muted">{session.name}</span>
              <StaffLogoutButton />
            </div>
          </div>
        </div>
      ) : null}
      {children}
    </div>
  );
}
