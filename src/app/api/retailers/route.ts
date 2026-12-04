import { NextRequest, NextResponse } from "next/server";
import { listRetailersByCountry } from "@/lib/paddles";
import { normalizeCountryCode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("country") || "";
  const country = normalizeCountryCode(raw);
  if (!country) {
    return NextResponse.json({ error: "country required" }, { status: 400 });
  }
  const retailers = await listRetailersByCountry(country);
  return NextResponse.json({ retailers, country });
}
