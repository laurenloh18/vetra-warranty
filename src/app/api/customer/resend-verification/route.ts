import { NextRequest } from "next/server";
import { resendCustomerVerification } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase();
    if (!email || !body.password) {
      return publicJson(
        { ok: false, error: "Email and password are required." },
        { status: 400 },
      );
    }

    const result = await resendCustomerVerification({
      email,
      password: body.password,
      req,
    });
    if (!result.ok) {
      return publicJson(result, { status: 400 });
    }
    return publicJson(result);
  } catch (error) {
    console.error("customer resend-verification error", error);
    return publicJson(
      { ok: false, error: "Could not resend verification email." },
      { status: 500 },
    );
  }
}
