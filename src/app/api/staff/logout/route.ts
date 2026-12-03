import { NextResponse } from "next/server";
import { logoutStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  await logoutStaff();
  return NextResponse.json({ ok: true });
}
