import { NextRequest } from "next/server";
import { isEmailConfigured, publicJson } from "@/lib/mail";
import { issueOwnershipCode } from "@/lib/ownership";
import {
  abortPendingRegistration,
  registerPaddle,
} from "@/lib/paddles";
import {
  checkRateLimit,
  clientIp,
  normalizePaddleKey,
} from "@/lib/rate-limit";
import { normalizeCountryCode } from "@/lib/types";
import {
  looksLikeAllowedImage,
  normalizeImageMime,
} from "@/lib/uploads";
import { parsePurchaseDateInput } from "@/lib/warranty";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const WINDOW_MS = 60 * 60 * 1000;

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id: rawId } = await ctx.params;
  const id = normalizePaddleKey(rawId);
  const ip = clientIp(req);

  const ipLimit = checkRateLimit({
    key: `register:ip:${ip}`,
    limit: 10,
    windowMs: WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return publicJson(
      { ok: false, error: "Too many registration attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSec) },
      },
    );
  }
  const paddleLimit = checkRateLimit({
    key: `register:paddle:${id}`,
    limit: 5,
    windowMs: WINDOW_MS,
  });
  if (!paddleLimit.ok) {
    return publicJson(
      { ok: false, error: "Too many attempts for this paddle. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(paddleLimit.retryAfterSec) },
      },
    );
  }

  try {
    if (!isEmailConfigured()) {
      return publicJson(
        {
          ok: false,
          error:
            "Email delivery is not configured (RESEND_API_KEY / EMAIL_FROM). Registration cannot complete until Vetra staff finishes email setup.",
        },
        { status: 503 },
      );
    }

    const form = await req.formData();
    const country = normalizeCountryCode(String(form.get("country") || ""));
    const retailerId = Number(form.get("retailerId"));
    const purchaseDateRaw = String(form.get("purchaseDate") || "");
    const purchaseDate = parsePurchaseDateInput(purchaseDateRaw);
    const customerName = String(form.get("customerName") || "");
    const customerEmail = String(form.get("customerEmail") || "");
    const customerPhone = String(form.get("customerPhone") || "");
    const receipt = form.get("receipt");

    if (
      !country ||
      !retailerId ||
      !purchaseDateRaw ||
      !customerName ||
      !customerEmail ||
      !(receipt instanceof File)
    ) {
      return publicJson(
        {
          ok: false,
          error: country
            ? "Missing required fields."
            : "Choose a valid purchase country / region.",
        },
        { status: 400 },
      );
    }

    if (!purchaseDate) {
      return publicJson(
        {
          ok: false,
          error: "Purchase date must be a valid date as dd/mm/yyyy.",
        },
        { status: 400 },
      );
    }

    if (receipt.size > MAX_BYTES) {
      return publicJson(
        { ok: false, error: "Receipt must be under 8MB." },
        { status: 400 },
      );
    }

    const mime = normalizeImageMime(receipt.type);
    if (!mime) {
      return publicJson(
        {
          ok: false,
          error: "Receipt must be a JPEG, PNG, WebP, or GIF image.",
        },
        { status: 400 },
      );
    }

    const buf = Buffer.from(await receipt.arrayBuffer());
    if (!looksLikeAllowedImage(buf, mime)) {
      return publicJson(
        { ok: false, error: "Receipt file does not match an allowed image type." },
        { status: 400 },
      );
    }

    const result = await registerPaddle({
      paddleId: id,
      country,
      retailerId,
      purchaseDate,
      customerName,
      customerEmail,
      customerPhone,
      receiptFilename: receipt.name || "receipt",
      receiptMime: mime,
      receiptData: buf,
    });

    if (!result.ok) {
      return publicJson(result as unknown as Record<string, unknown>, {
        status: result.blocked ? 403 : 400,
      });
    }

    const verify = await issueOwnershipCode({
      paddleId: id,
      email: result.registration.customer_email,
      purpose: "email_verify",
      registeredEmail: result.registration.customer_email,
    });

    if (!verify.ok) {
      await abortPendingRegistration(id);
      return publicJson(
        {
          ok: false,
          error:
            verify.error ||
            "Could not send verification email. Registration was not completed.",
        },
        { status: verify.emailDown ? 503 : 400 },
      );
    }

    return publicJson({
      ok: true,
      flags: result.flags,
      pendingVerification: true,
      message: "Check your email for a verification code to activate warranty.",
    });
  } catch (error) {
    console.error("register error", error);
    return publicJson(
      { ok: false, error: "Server error during registration." },
      { status: 500 },
    );
  }
}
