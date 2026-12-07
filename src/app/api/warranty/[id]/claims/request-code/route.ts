import { NextRequest } from "next/server";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

/**
 * Legacy claim OTP endpoint.
 * Claims require a verified Vetra customer account session.
 */
export async function POST(_req: NextRequest) {
  return publicJson(
    {
      ok: false,
      error:
        "Sign in with your verified Vetra account to submit a claim. Email claim codes are no longer used.",
    },
    { status: 400 },
  );
}
