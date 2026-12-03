import { NextRequest, NextResponse } from "next/server";
import { isEmailConfigured } from "@/lib/mail";
import { issueOwnershipCode } from "@/lib/ownership";
import { registerPaddle } from "@/lib/paddles";
import {
  checkRateLimit,
  clientIp,
  normalizePaddleKey,
} from "@/lib/rate-limit";
import {
  looksLikeAllowedImage,
  normalizeImageMime,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const WINDOW_MS = 60 * 60 * 1000;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const id = normalizePaddleKey(rawId);
  const ip = clientIp(req);

  const ipLimit = checkRateLimit({
    key: `register:ip:${ip}`,
    limit: 10,
    windowMs: WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many registration attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSec) },
      },
    );
  }
  const paddleLimit = checkRateLimit({
    key: `register:paddle:${id}`,
    limit: 5,
    windowMs: WINDOW_MS,
  });
  if (!paddleLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many attempts for this paddle. Try again later." },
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
            "Email delivery is not configured (RESEND_API_KEY). Registration cannot complete until Vetra staff finishes email setup.",
        },
        { status: 503 },
      );
    }

    const form = await req.formData();
    const country = String(form.get("country") || "");
    const retailerId = Number(form.get("retailerId"));
    const purchaseDate = String(form.get("purchaseDate") || "");
    const customerName = String(form.get("customerName") || "");
    const customerEmail = String(form.get("customerEmail") || "");
    const customerPhone = String(form.get("customerPhone") || "");
    const receipt = form.get("receipt");

    if (
      !country ||
      !retailerId ||
      !purchaseDate ||
      !customerName ||
      !customerEmail ||
      !(receipt instanceof File)
    ) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields." },
        { status: 400 },
      );
    }

    if (receipt.size > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Receipt must be under 8MB." },
        { status: 400 },
      );
    }

    const mime = normalizeImageMime(receipt.type);
    if (!mime) {
      return NextResponse.json(
        {
          ok: false,
          error: "Receipt must be a JPEG, PNG, WebP, or GIF image.",
        },
        { status: 400 },
      );
    }

    const buf = Buffer.from(await receipt.arrayBuffer());
    if (!looksLikeAllowedImage(buf, mime)) {
      return NextResponse.json(
        { ok: false, error: "Receipt file does not match an allowed image type." },
        { status: 400 },
      );
    }

    const result = await registerPaddle({
      paddleId: id,
      country,
      retailerId,
      purchaseDate,
      customerName,
      customerEmail,
      customerPhone,
      receiptFilename: receipt.name || "receipt",
      receiptMime: mime,
      receiptData: buf,
    });

    if (!result.ok) {
      return NextResponse.json(result, {
        status: result.blocked ? 403 : 400,
      });
    }

    const verify = await issueOwnershipCode({
      paddleId: id,
      email: result.registration.customer_email,
      purpose: "email_verify",
      registeredEmail: result.registration.customer_email,
    });

    if (!verify.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            verify.error ||
            "Registration saved as pending, but the verification email could not be sent. Contact Vetra staff.",
          pendingVerification: true,
          emailDown: Boolean(verify.emailDown),
        },
        { status: verify.emailDown ? 503 : 400 },
      );
    }

    // Never include the verification code in the HTTP response
    return NextResponse.json({
      ok: true,
      flags: result.flags,
      warrantyEndsAt: result.registration.warranty_ends_at,
      pendingVerification: true,
      message: "Check your email for a verification code to activate warranty.",
    });
  } catch (error) {
    console.error("register error", error);
    return NextResponse.json(
      { ok: false, error: "Server error during registration." },
      { status: 500 },
    );
  }
}
