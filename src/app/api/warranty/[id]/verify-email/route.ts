import { NextRequest, NextResponse } from "next/server";
import {
  getRegistration,
  markRegistrationEmailVerified,
} from "@/lib/paddles";
import { consumeOwnershipCode, issueOwnershipCode } from "@/lib/ownership";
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
    key: `verify-email:ip:${ip}`,
    limit: 20,
    windowMs: WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      code?: string;
      action?: "request" | "confirm";
    };
    const email = String(body.email || "").trim();
    const action = body.action === "confirm" ? "confirm" : "request";
    if (!email) {
      return NextResponse.json(
        { ok: false, error: "Email is required." },
        { status: 400 },
      );
    }

    const reg = await getRegistration(paddleId);
    if (!reg) {
      return NextResponse.json(
        { ok: false, error: "Registration not found." },
        { status: 404 },
      );
    }

    if (action === "request") {
      const paddleLimit = checkRateLimit({
        key: `verify-email:paddle:${paddleId}`,
        limit: 8,
        windowMs: WINDOW_MS,
      });
      if (!paddleLimit.ok) {
        return NextResponse.json(
          { ok: false, error: "Too many verification emails for this paddle." },
          { status: 429 },
        );
      }
      const result = await issueOwnershipCode({
        paddleId,
        email,
        purpose: "email_verify",
        registeredEmail: reg.customer_email,
      });
      if (!result.ok) {
        return NextResponse.json({
          ok: true,
          message:
            "If that email matches the registration, a verification code was issued.",
        });
      }
      return NextResponse.json({
        ok: true,
        message:
          "If that email matches the registration, a verification code was issued.",
        delivered: result.delivered,
        ...(result.code ? { code: result.code } : {}),
      });
    }

    const code = String(body.code || "").trim();
    if (!code) {
      return NextResponse.json(
        { ok: false, error: "Verification code is required." },
        { status: 400 },
      );
    }
    const ok = await consumeOwnershipCode({
      paddleId,
      email,
      purpose: "email_verify",
      code,
    });
    if (!ok) {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired verification code." },
        { status: 400 },
      );
    }
    await markRegistrationEmailVerified(paddleId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("verify-email error", error);
    return NextResponse.json(
      { ok: false, error: "Server error verifying email." },
      { status: 500 },
    );
  }
}
