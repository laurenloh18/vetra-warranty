import { NextRequest } from "next/server";
import { issueCustomerEmailCode } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";
import { sqlOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase();
    if (!email) {
      return publicJson(
        { ok: false, error: "Email is required." },
        { status: 400 },
      );
    }

    const user = await sqlOne<{
      id: number;
      email: string;
      email_verified_at: string | Date | null;
    }>(
      `select id, email, email_verified_at from customer_users where email = $1`,
      [email],
    );

    // Always return a generic success when the account is missing/verified
    // to avoid email enumeration.
    if (!user) {
      return publicJson({
        ok: true,
        message: "If that account needs verification, a code was sent.",
      });
    }
    if (user.email_verified_at) {
      return publicJson({
        ok: true,
        message: "If that account needs verification, a code was sent.",
      });
    }

    const issued = await issueCustomerEmailCode({
      customerUserId: user.id,
      email: user.email,
      req,
    });
    if (!issued.ok) {
      return publicJson(issued, { status: 400 });
    }
    if (issued.autoVerified) {
      return publicJson({
        ok: true,
        autoVerified: true,
        message: "Email verified. You can sign in.",
      });
    }
    return publicJson({
      ok: true,
      message: "If that account needs verification, a code was sent.",
    });
  } catch (error) {
    console.error("customer resend-verification error", error);
    return publicJson(
      { ok: false, error: "Could not resend verification email." },
      { status: 500 },
    );
  }
}
