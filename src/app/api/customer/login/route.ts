import { NextRequest } from "next/server";
import { loginCustomer } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };
    if (!body.email || !body.password) {
      return publicJson(
        { ok: false, error: "Email and password are required." },
        { status: 400 },
      );
    }
    const result = await loginCustomer(body.email, body.password, req);
    if (!result.ok) {
      return publicJson(result, { status: 401 });
    }
    if (result.needsVerification) {
      return publicJson({
        ok: true,
        needsVerification: true,
        email: result.email,
        message: "Enter the verification code sent to your email.",
      });
    }
    return publicJson({
      ok: true,
      needsVerification: false,
      customer: result.customer,
    });
  } catch (error) {
    console.error("customer login error", error);
    return publicJson(
      { ok: false, error: "Could not sign in." },
      { status: 500 },
    );
  }
}
