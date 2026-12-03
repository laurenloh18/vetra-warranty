import { NextRequest, NextResponse } from "next/server";
import { listRetailersByCountry } from "@/lib/paddles";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const country = req.nextUrl.searchParams.get("country")?.toUpperCase();
  if (!country) {
    return NextResponse.json({ error: "country required" }, { status: 400 });
  }
  const retailers = await listRetailersByCountry(country);
  return NextResponse.json({ retailers });
}
