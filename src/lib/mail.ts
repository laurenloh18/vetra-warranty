export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/**
 * Send transactional email via Resend.
 * Returns sent:false when RESEND_API_KEY is missing or the API call fails.
 */
export async function sendPlainEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    return { sent: false, reason: "RESEND_API_KEY is not set" };
  }
  const from =
    process.env.EMAIL_FROM?.trim() || "Vetra Warranty <onboarding@resend.dev>";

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
      console.error("resend error", res.status, await res.text().catch(() => ""));
      return { sent: false, reason: "email_provider_error" };
    }
    return { sent: true };
  } catch (error) {
    console.error("resend exception", error);
    return { sent: false, reason: "email_provider_error" };
  }
}
