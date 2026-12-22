// Server-side email over Resend's HTTP API. Bookings, quote requests, plans and referrals use it through
// lib/notify/outbox.ts, which logs each email and never sends one twice. Firewood's Stripe webhook
// (switched off) calls it directly.
//
// With no RESEND_API_KEY nothing is sent and the caller is told so; Jimmy's emails then go through
// FormSubmit instead (lib/notify/formsubmit.ts). Notices go to content/site.ts `email`.
//
//   RESEND_API_KEY   The only thing needed for Jimmy's notices. Without EMAIL_FROM they come from
//                    Resend's shared address, onboarding@resend.dev, which Resend only delivers to
//                    the Resend account's own address. So the account must be opened with the
//                    business email above, and customer confirmations are skipped.
//   EMAIL_FROM       e.g. "Keystone Gutter Glow <bookings@keystonegutterglow.com>". Set it once
//                    keystonegutterglow.com is verified in Resend; customers get confirmations then.
//   RESEND_API_URL   Tests only: a stand-in for Resend on this computer. Ignored unless it's localhost.

import { site } from "@/content/site";

/** Resend's shared sender for accounts with no verified domain. */
export const SHARED_SENDER = "Keystone Gutter Glow <onboarding@resend.dev>";

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Resend sends one email per key in 24 hours, however often it's asked */
  idempotencyKey?: string;
}

export type SendResult = { sent: true; id?: string } | { sent: false; reason: "not_configured" | "failed"; detail?: string };

type Env = Record<string, string | undefined>;

/** Whether Jimmy's notices can be sent. */
export function emailConfigured(env: Env = process.env) {
  return !!env.RESEND_API_KEY;
}

/** Whether customers can be emailed too. That needs a sender on Keystone's own verified domain. */
export function customerEmailConfigured(env: Env = process.env) {
  return !!(env.RESEND_API_KEY && env.EMAIL_FROM);
}

export function ownerEmail(): string {
  return site.email;
}

function endpoint(): string {
  const local = process.env.RESEND_API_URL;
  return local && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(local) ? `${local}/emails` : "https://api.resend.com/emails";
}

export async function sendEmail(email: Email): Promise<SendResult> {
  if (!emailConfigured()) {
    console.warn(`[email] not configured, skipped: ${email.subject}`);
    return { sent: false, reason: "not_configured" };
  }
  const toOwner = email.to.trim().toLowerCase() === ownerEmail().toLowerCase();
  if (!toOwner && !customerEmailConfigured()) {
    // The shared sender can't reach customers, so don't try.
    console.warn(`[email] customer emails need EMAIL_FROM on a verified domain, skipped: ${email.subject}`);
    return { sent: false, reason: "not_configured" };
  }
  const post = () =>
    fetch(endpoint(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(email.idempotencyKey ? { "Idempotency-Key": email.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || SHARED_SENDER,
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
        reply_to: email.replyTo,
      }),
      signal: AbortSignal.timeout(8000),
    });
  try {
    let res: Response | null = null;
    try {
      res = await post();
    } catch (err) {
      if (!email.idempotencyKey) throw err;
    }
    // A blip (no answer, a rate limit, trouble at Resend) gets one more go. The key makes that safe.
    if (!res || (email.idempotencyKey && (res.status === 429 || res.status >= 500))) {
      await new Promise((r) => setTimeout(r, 600));
      res = await post();
    }
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
      return { sent: true, id: typeof data?.id === "string" ? data.id : undefined };
    }
    // Resend says why (a bad key, an unverified domain, the shared sender's own-address rule).
    const why = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[email] send failed (${res.status}): ${email.subject}${why ? ` | ${why}` : ""}`);
    return { sent: false, reason: "failed", detail: String(res.status) };
  } catch (err) {
    console.error("[email] send failed", err);
    return { sent: false, reason: "failed" };
  }
}
