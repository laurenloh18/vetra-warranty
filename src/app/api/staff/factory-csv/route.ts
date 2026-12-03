import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { factoryCsvRows } from "@/lib/paddles";
import { FIRST_BATCH_ID } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const batchId =
    req.nextUrl.searchParams.get("batch") || FIRST_BATCH_ID;
  const rows = await factoryCsvRows(batchId);
  const csv = ["paddle_id,nfc_url", ...rows.map((r) => `${r.id},${r.url}`)].join(
    "\n",
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vetra-factory-${batchId}.csv"`,
    },
  });
}
