import { NextRequest, NextResponse } from "next/server";
import { createHash, randomInt } from "node:crypto";
import { getStaffSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getPaddle } from "@/lib/paddles";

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
  const paddleId = id.trim().toUpperCase();

  const body = (await req.json()) as { email?: string };
  const email = body.email?.trim().toLowerCase() ?? "";
  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Email required" }, { status: 400 });
  }

  const paddle = await getPaddle(paddleId);
  if (!paddle) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (paddle.replaces_paddle_id) {
    return NextResponse.json(
      { error: "Replacement paddles cannot be re-owned" },
      { status: 400 },
    );
  }
  if (paddle.status === "revoked") {
    return NextResponse.json(
      { error: "Revoked paddles cannot be re-owned" },
      { status: 400 },
    );
  }

  // `ownership_codes` is used as a pre-authorization gate for warranty
  // registration. The customer-facing UX in this build does not expose the
  // code entry UI; we only require that a row exists and is unconsumed.
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const codeSeed = `${paddleId}:${email}:${randomInt(1, 1_000_000)}`;
  const codeHash = createHash("sha256").update(codeSeed).digest("hex");

  await sql(
    `delete from ownership_codes
     where paddle_id = $1
       and purpose = 'email_verify'
       and email = $2`,
    [paddleId, email],
  );

  await sql(
    `insert into ownership_codes (paddle_id, purpose, code_hash, email, expires_at)
     values ($1, 'email_verify', $2, $3, $4)`,
    [paddleId, codeHash, email, expiresAt.toISOString()],
  );

  return NextResponse.json({ ok: true });
}

