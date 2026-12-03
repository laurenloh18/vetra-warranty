import { NextRequest, NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import {
  clearPaddleFlag,
  getPaddle,
  getPaddleEvents,
  getRegistration,
  revokePaddle,
} from "@/lib/paddles";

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
  const paddle = await getPaddle(id);
  if (!paddle) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const registration = await getRegistration(id);
  const events = await getPaddleEvents(id);
  return NextResponse.json({ paddle, registration, events });
}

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
    action?: "revoke" | "clear_flag";
    reason?: string;
  };
  if (body.action === "revoke") {
    await revokePaddle(id, session.email, body.reason || "Revoked by staff");
    return NextResponse.json({ ok: true });
  }
  if (body.action === "clear_flag") {
    await clearPaddleFlag(id, session.email);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
