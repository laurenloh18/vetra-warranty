import { NextRequest, NextResponse } from "next/server";
import { loginStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { email?: string; password?: string };
  if (!body.email || !body.password) {
    return NextResponse.json(
      { ok: false, error: "Email and password required." },
      { status: 400 },
    );
  }
  const result = await loginStaff(body.email, body.password, req);
  if (!result.ok) {
    return NextResponse.json(result, { status: 401 });
  }
  return NextResponse.json(result);
}
