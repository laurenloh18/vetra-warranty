import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** OTP claim codes removed — customers prove ownership via Vetra account login. */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "Email codes are no longer used. Sign in to your Vetra account to submit a claim.",
    },
    { status: 410 },
  );
}
