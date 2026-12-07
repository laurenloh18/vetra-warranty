import { NextRequest } from "next/server";
import { signupCustomer } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      name?: string;
    };
    if (!body.email || !body.password || !body.name) {
      return publicJson(
        { ok: false, error: "Name, email, and password are required." },
        { status: 400 },
      );
    }
    const result = await signupCustomer({
      email: body.email,
      password: body.password,
      name: body.name,
      req,
    });
    if (!result.ok) {
      return publicJson(result, { status: 400 });
    }
    if (result.needsVerification) {
      return publicJson({
        ok: true,
        needsVerification: true,
        email: result.email,
        message: "Check your email for a verification code to finish sign-up.",
      });
    }
    return publicJson({
      ok: true,
      needsVerification: false,
      customer: result.customer,
    });
  } catch (error) {
    console.error("customer signup error", error);
    return publicJson(
      { ok: false, error: "Could not create account." },
      { status: 500 },
    );
  }
}
