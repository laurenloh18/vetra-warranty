import { NextRequest } from "next/server";
import { verifyCustomerEmailCode } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; code?: string };
    if (!body.email || !body.code?.trim()) {
      return publicJson(
        { ok: false, error: "Email and verification code are required." },
        { status: 400 },
      );
    }
    const result = await verifyCustomerEmailCode({
      email: body.email,
      code: body.code,
      req,
    });
    if (!result.ok) {
      return publicJson(result, { status: 400 });
    }
    return publicJson({ ok: true, customer: result.customer });
  } catch (error) {
    console.error("customer verify-email error", error);
    return publicJson(
      { ok: false, error: "Could not verify email." },
      { status: 500 },
    );
  }
}
