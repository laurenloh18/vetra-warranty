import { NextRequest, NextResponse } from "next/server";
import { createClaim } from "@/lib/paddles";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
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
  const { id } = await ctx.params;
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
    key: `claim:paddle:${id}`,
    limit: 10,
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
    const photo = form.get("photo");

    if (!customerName || !customerEmail || !description) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields." },
        { status: 400 },
      );
    }

    let photoFilename: string | undefined;
    let photoMime: string | undefined;
    let photoData: Buffer | undefined;
    if (photo instanceof File && photo.size > 0) {
      if (photo.size > MAX_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Photo must be under 8MB." },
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
      paddleId: id,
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
