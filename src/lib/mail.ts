/**
 * Optional transactional email. When unset, callers use in-band delivery
 * (dev code / verify link shown only after ownership checks).
 */
export async function sendPlainEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean }> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || "Vetra Warranty <onboarding@resend.dev>";
  if (!key) return { sent: false };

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
    return { sent: res.ok };
  } catch {
    return { sent: false };
  }
}
