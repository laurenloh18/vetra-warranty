import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StaffLoginForm } from "@/components/StaffLoginForm";
import { getStaffSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StaffLoginPage() {
  const session = await getStaffSession();
  if (session) redirect("/staff");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-md px-5 py-14 md:px-10">
        <h1 className="font-display text-5xl">Staff</h1>
        <p className="mt-2 text-muted">
          Sign in to look up paddles, review flags, and manage claims.
        </p>
        <div className="surface mt-8 rounded-3xl p-6">
          <StaffLoginForm />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
