import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { composePaddleId } from "@/lib/ids";
import { linkReplacementPaddle } from "@/lib/paddles";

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
  const claimId = Number(id);
  if (!Number.isFinite(claimId) || claimId <= 0) {
    return NextResponse.json({ error: "Invalid claim id" }, { status: 400 });
  }

  const body = (await req.json()) as { replacementPaddleId?: string };
  const replacementPaddleId = composePaddleId(body.replacementPaddleId ?? "");
  if (!replacementPaddleId) {
    return NextResponse.json(
      { ok: false, error: "Enter a replacement paddle ID." },
      { status: 400 },
    );
  }

  const result = await linkReplacementPaddle({
    claimId,
    replacementPaddleId,
    staffEmail: session.email,
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
