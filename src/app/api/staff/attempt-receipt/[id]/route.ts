import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { getRegistrationAttemptReceipt } from "@/lib/paddles";
import {
  ALLOWED_IMAGE_MIME,
  normalizeImageMime,
  safeAttachmentFilename,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const attemptId = Number(id);
  if (!Number.isFinite(attemptId) || attemptId <= 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const receipt = await getRegistrationAttemptReceipt(attemptId);
  if (!receipt?.receipt_data) {
    return NextResponse.json({ error: "No receipt" }, { status: 404 });
  }
  const data = Buffer.from(receipt.receipt_data);
  const safeMime = normalizeImageMime(receipt.receipt_mime);
  const contentType =
    safeMime && ALLOWED_IMAGE_MIME.has(safeMime)
      ? safeMime
      : "application/octet-stream";
  const filename = safeAttachmentFilename(receipt.receipt_filename);

  return new NextResponse(data, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
