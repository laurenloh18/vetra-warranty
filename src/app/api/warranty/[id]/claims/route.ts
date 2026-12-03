import { NextRequest, NextResponse } from "next/server";
import { createClaim, getRegistration } from "@/lib/paddles";
import { consumeOwnershipCode } from "@/lib/ownership";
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

const MAX_BYTES = 2 * 1024 * 1024;
const WINDOW_MS = 60 * 60 * 1000;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const paddleId = normalizePaddleKey(rawId);
  const ip = clientIp(req);

  const ipLimit = checkRateLimit({
    key: `claim:ip:${ip}`,
    limit: 20,
    windowMs: WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many claim attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSec) },
      },
    );
  }
  const paddleLimit = checkRateLimit({
    key: `claim:paddle:${paddleId}`,
    limit: 8,
    windowMs: WINDOW_MS,
  });
  if (!paddleLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many claims for this paddle. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(paddleLimit.retryAfterSec) },
      },
    );
  }

  try {
    const form = await req.formData();
    const customerName = String(form.get("customerName") || "");
    const customerEmail = String(form.get("customerEmail") || "");
    const description = String(form.get("description") || "");
    const verificationCode = String(form.get("verificationCode") || "");
    const photo = form.get("photo");

    if (!customerName || !customerEmail || !description || !verificationCode) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Name, registration email, description, and verification code are required.",
        },
        { status: 400 },
      );
    }

    const reg = await getRegistration(paddleId);
    if (!reg) {
      return NextResponse.json(
        { ok: false, error: "Only registered paddles can submit warranty claims." },
        { status: 400 },
      );
    }

    const codeOk = await consumeOwnershipCode({
      paddleId,
      email: customerEmail,
      purpose: "claim",
      code: verificationCode,
    });
    if (!codeOk) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid or expired verification code. Request a new code with the registration email.",
        },
        { status: 403 },
      );
    }

    let photoFilename: string | undefined;
    let photoMime: string | undefined;
    let photoData: Buffer | undefined;
    if (photo instanceof File && photo.size > 0) {
      if (photo.size > MAX_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Photo must be under 2MB." },
          { status: 400 },
        );
      }
      const mime = normalizeImageMime(photo.type);
      if (!mime) {
        return NextResponse.json(
          {
            ok: false,
            error: "Photo must be a JPEG, PNG, WebP, or GIF image.",
          },
          { status: 400 },
        );
      }
      const buf = Buffer.from(await photo.arrayBuffer());
      if (!looksLikeAllowedImage(buf, mime)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Photo file does not match an allowed image type.",
          },
          { status: 400 },
        );
      }
      photoFilename = photo.name || "photo";
      photoMime = mime;
      photoData = buf;
    }

    const result = await createClaim({
      paddleId,
      customerName,
      customerEmail,
      description,
      photoFilename,
      photoMime,
      photoData,
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json({ ok: true, claimId: result.claim.id });
  } catch (error) {
    console.error("claim error", error);
    return NextResponse.json(
      { ok: false, error: "Server error submitting claim." },
      { status: 500 },
    );
  }
}
