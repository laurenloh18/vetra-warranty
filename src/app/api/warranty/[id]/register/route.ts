import { NextRequest, NextResponse } from "next/server";
import { registerPaddle } from "@/lib/paddles";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  try {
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

    const buf = Buffer.from(await receipt.arrayBuffer());
    const result = await registerPaddle({
      paddleId: id,
      country,
      retailerId,
      purchaseDate,
      customerName,
      customerEmail,
      customerPhone,
      receiptFilename: receipt.name || "receipt",
      receiptMime: receipt.type || "application/octet-stream",
      receiptData: buf,
    });

    if (!result.ok) {
      return NextResponse.json(result, {
        status: result.blocked ? 403 : 400,
      });
    }

    return NextResponse.json({
      ok: true,
      flags: result.flags,
      warrantyEndsAt: result.registration.warranty_ends_at,
    });
  } catch (error) {
    console.error("register error", error);
    return NextResponse.json(
      { ok: false, error: "Server error during registration." },
      { status: 500 },
    );
  }
}
