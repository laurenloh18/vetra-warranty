import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { getReceipt } from "@/lib/paddles";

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
  const receipt = await getReceipt(id);
  if (!receipt?.receipt_data) {
    return NextResponse.json({ error: "No receipt" }, { status: 404 });
  }
  const data = Buffer.from(receipt.receipt_data);
  return new NextResponse(data, {
    headers: {
      "Content-Type": receipt.receipt_mime || "application/octet-stream",
      "Content-Disposition": `inline; filename="${receipt.receipt_filename || "receipt"}"`,
    },
  });
}
