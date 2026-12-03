import { NextRequest, NextResponse } from "next/server";
import { createClaim } from "@/lib/paddles";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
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
      photoFilename = photo.name || "photo";
      photoMime = photo.type || "application/octet-stream";
      photoData = Buffer.from(await photo.arrayBuffer());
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
