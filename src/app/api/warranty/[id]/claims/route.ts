import { NextRequest, NextResponse } from "next/server";
import { getVerifiedCustomerSession } from "@/lib/customer-auth";
import { createClaim, getRegistration } from "@/lib/paddles";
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
  const ip = clientIp(req);
  if (ip) {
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
  }

  try {
    const session = await getVerifiedCustomerSession();
    if (!session) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Sign in with a verified Vetra account email to submit a claim.",
        },
        { status: 401 },
      );
    }

    const form = await req.formData();
    const description = String(form.get("description") || "");
    const photo = form.get("photo");

    if (!description.trim()) {
      return NextResponse.json(
        { ok: false, error: "Describe the issue." },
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

    const ownsById =
      reg.customer_user_id != null &&
      Number(reg.customer_user_id) === session.id;
    const ownsByEmail =
      reg.customer_email.trim().toLowerCase() === session.email.toLowerCase();
    if (!ownsById && !ownsByEmail) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "This paddle is registered to a different Vetra account. Sign in with the owner email.",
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
      customerName: session.name,
      customerEmail: session.email,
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
