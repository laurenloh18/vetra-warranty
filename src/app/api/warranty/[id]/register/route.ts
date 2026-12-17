import { NextRequest } from "next/server";
import { getVerifiedCustomerSession } from "@/lib/customer-auth";
import { publicJson } from "@/lib/mail";
import { registerPaddle } from "@/lib/paddles";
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
  const ip = clientIp(req);
  if (ip) {
    const ipLimit = checkRateLimit({
      key: `register:ip:${ip}`,
      limit: 10,
      windowMs: WINDOW_MS,
    });
    if (!ipLimit.ok) {
      return publicJson(
        {
          ok: false,
          error: "Too many registration attempts. Try again later.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSec) },
        },
      );
    }
  }

  try {
    const session = await getVerifiedCustomerSession();
    if (!session) {
      return publicJson(
        {
          ok: false,
          error:
            "Sign in with a verified Vetra account email before registering warranty.",
        },
        { status: 401 },
      );
    }

    const form = await req.formData();
    const country = normalizeCountryCode(String(form.get("country") || ""));
    const retailerId = Number(form.get("retailerId"));
    const purchaseDateRaw = String(form.get("purchaseDate") || "");
    const purchaseDate = parsePurchaseDateInput(purchaseDateRaw);
    const customerPhone = String(form.get("customerPhone") || "").trim();
    const receipt = form.get("receipt");

    // Name/email always come from the authenticated account
    const customerName = session.name;
    const customerEmail = session.email;

    if (
      !country ||
      !retailerId ||
      !purchaseDateRaw ||
      !customerPhone ||
      !(receipt instanceof File)
    ) {
      return publicJson(
        {
          ok: false,
          error: country
            ? !customerPhone
              ? "Phone number is required."
              : "Missing required fields."
            : "Choose a valid purchase country / region.",
        },
        { status: 400 },
      );
    }

    if (country !== "MY") {
      return publicJson(
        {
          ok: false,
          error:
            "This page only registers Malaysia purchases. Choose another region above.",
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
        {
          ok: false,
          error: "Receipt file does not match an allowed image type.",
        },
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
      customerUserId: session.id,
      receiptFilename: receipt.name || "receipt",
      receiptMime: mime,
      receiptData: buf,
    });

    if (!result.ok) {
      return publicJson(result as unknown as Record<string, unknown>, {
        status: result.blocked ? 403 : 400,
      });
    }

    return publicJson({
      ok: true,
      activated: true,
      message: "You're all set! Your warranty is now registered.",
    });
  } catch (error) {
    console.error("register error", error);
    return publicJson(
      { ok: false, error: "Server error during registration." },
      { status: 500 },
    );
  }
}
