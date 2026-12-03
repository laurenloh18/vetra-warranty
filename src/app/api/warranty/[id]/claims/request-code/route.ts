import { NextRequest, NextResponse } from "next/server";
import { isEmailConfigured } from "@/lib/mail";
import { issueOwnershipCode } from "@/lib/ownership";
import { getRegistration } from "@/lib/paddles";
import { checkRateLimit, clientIp, normalizePaddleKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const WINDOW_MS = 60 * 60 * 1000;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const paddleId = normalizePaddleKey(rawId);
  const ip = clientIp(req);

  const ipLimit = checkRateLimit({
    key: `claim-code:ip:${ip}`,
    limit: 10,
    windowMs: WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many code requests. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSec) },
      },
    );
  }
  const paddleLimit = checkRateLimit({
    key: `claim-code:paddle:${paddleId}`,
    limit: 5,
    windowMs: WINDOW_MS,
  });
  if (!paddleLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many code requests for this paddle." },
      {
        status: 429,
        headers: { "Retry-After": String(paddleLimit.retryAfterSec) },
      },
    );
  }

  try {
    if (!isEmailConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Email delivery is not configured (RESEND_API_KEY). Claim codes cannot be sent until Vetra staff finishes email setup.",
        },
        { status: 503 },
      );
    }

    const body = (await req.json()) as { email?: string };
    const email = String(body.email || "").trim();
    if (!email) {
      return NextResponse.json(
        { ok: false, error: "Email is required." },
        { status: 400 },
      );
    }

    const reg = await getRegistration(paddleId);
    const generic = {
      ok: true as const,
      message:
        "If that email owns this paddle’s registration, a verification code was emailed.",
    };

    if (!reg) {
      return NextResponse.json(generic);
    }

    const result = await issueOwnershipCode({
      paddleId,
      email,
      purpose: "claim",
      registeredEmail: reg.customer_email,
    });

    if (!result.ok) {
      if (result.emailDown) {
        return NextResponse.json(
          { ok: false, error: result.error },
          { status: 503 },
        );
      }
      // Email mismatch — same outer shape to avoid enumeration
      return NextResponse.json(generic);
    }

    // Never return the code in JSON
    return NextResponse.json(generic);
  } catch (error) {
    console.error("claim request-code error", error);
    return NextResponse.json(
      { ok: false, error: "Server error requesting code." },
      { status: 500 },
    );
  }
}
