import { NextRequest } from "next/server";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

/**
 * Legacy paddle OTP verify endpoint.
 * Customer accounts now verify via /api/customer/verify-email after password signup.
 */
export async function POST(_req: NextRequest) {
  return publicJson(
    {
      ok: false,
      error:
        "Use your Vetra account email verification code (sent after sign-up or sign-in) instead of paddle email codes.",
    },
    { status: 400 },
  );
}
