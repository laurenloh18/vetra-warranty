import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Email OTP verification removed — warranty uses Vetra customer password accounts. */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error:
        "Email verification codes are no longer used. Sign in with your Vetra account to manage warranty.",
    },
    { status: 410 },
  );
}
