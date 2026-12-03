function isHostedRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.DATABASE_URL?.trim())
  );
}

/** Both Resend key and From address are required to send ownership codes. */
export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim(),
  );
}

/**
 * Hosted/production should have mailer config. Warns at boot; register/claim
 * verify routes still fail closed via isEmailConfigured() checks.
 */
export function assertEmailConfiguredForHosted(): void {
  if (isHostedRuntime() && !isEmailConfigured()) {
    console.error(
      "[vetra] RESEND_API_KEY and EMAIL_FROM must be set — registration and claim verification will return 503 until configured.",
    );
  }
}

/**
 * Send transactional email via Resend.
 * Never logs the message body (may contain one-time codes).
 */
export async function sendPlainEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) {
    return { sent: false, reason: "email_not_configured" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
      }),
    });
    if (!res.ok) {
      console.error("resend error", res.status);
      return { sent: false, reason: "email_provider_error" };
    }
    return { sent: true };
  } catch {
    console.error("resend exception");
    return { sent: false, reason: "email_provider_error" };
  }
}

/** Strip any accidental OTP fields before returning JSON to browsers. */
export function publicJson(
  body: Record<string, unknown>,
  init?: ResponseInit,
): Response {
  const unsafe = [
    "code",
    "verifyCode",
    "otp",
    "token",
    "verificationCode",
    "devCode",
  ];
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (unsafe.includes(k)) continue;
    safe[k] = v;
  }
  return Response.json(safe, init);
}
