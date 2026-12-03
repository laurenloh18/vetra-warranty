import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { updateClaimStatus } from "@/lib/paddles";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const body = (await req.json()) as {
    status?: string;
    notes?: string;
  };
  if (!body.status) {
    return NextResponse.json({ error: "status required" }, { status: 400 });
  }
  await updateClaimStatus(
    Number(id),
    body.status,
    session.email,
    body.notes,
  );
  return NextResponse.json({ ok: true });
}
