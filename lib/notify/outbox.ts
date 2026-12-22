import { getBookingStore } from "@/lib/booking/store";
import type { EmailRecord, NewEmail } from "@/lib/booking/types";
import { isDemoStorage } from "@/lib/storage";
import { deployEnv } from "@/lib/deploy";
import { signCheck } from "./check";
import { customerEmailConfigured, emailConfigured, ownerEmail, sendEmail, type SendResult } from "./email";
import { formSubmitEnabled } from "./formsubmit";
import type { Notice } from "./notice";
import { noticeEmail } from "./templates";

// Sends the emails about bookings, quote requests, plans and referrals. Every email goes in the
// email_log table first, under a key that says what it is ("booking:KGG-7F3K2:customer"):
//   - the same key never sends twice, however often a request is retried
//   - a failure is recorded, and tried again by the daily job for up to three days
//   - the contents are dropped once the email provider has taken it
// Resend gets the same key as its Idempotency-Key, so a send that worked but whose answer got lost
// isn't repeated either.
//
// Jimmy's email goes from the server when Resend is set up. If it isn't, or Resend refuses, the customer's
// browser sends it through FormSubmit, the way it always has (lib/notify/notice.ts).
//
// Nothing is ever sent from the demo store or a preview copy.

type Env = Record<string, string | undefined>;

const RETRY_FOR_DAYS = 3;
const RETRY_AFTER_MS = 60 * 60_000;
const MAX_ATTEMPTS = 8;
/** Customer emails one address can be sent in a day, so the forms can't be used to flood someone's inbox. */
export const CUSTOMER_EMAILS_PER_DAY = 6;

const realDeploy = (env: Env) => deployEnv(env) !== "preview" && !isDemoStorage(env);

/** Whether the server can email Jimmy itself. */
export function serverEmailOn(env: Env = process.env): boolean {
  return emailConfigured(env) && realDeploy(env);
}

/** Whether customers get confirmations. That also needs EMAIL_FROM on the verified domain. */
export function customerEmailOn(env: Env = process.env): boolean {
  return customerEmailConfigured(env) && realDeploy(env);
}

/** Whether Jimmy can be told about anything at all, one way or the other. */
export function ownerNoticesOn(env: Env = process.env): boolean {
  return serverEmailOn(env) || formSubmitEnabled(env);
}

/** sent: the email provider has it. failed: it doesn't. off: this kind of email isn't switched on. */
export type EmailOutcome = "sent" | "failed" | "off";

/** How long one request can take to send an email, and how often another one looks. */
const SENDING_MS = 12_000;
const SENDING_CHECKS = 30;
const isBeingSent = (e: EmailRecord) => e.status === "pending" && e.attempts === 0 && Date.now() - Date.parse(e.createdAt) < SENDING_MS;

async function send(email: NewEmail): Promise<"sent" | "failed"> {
  const store = getBookingStore();
  let attempts = 0;
  let logged = false;
  let toSend: { subject: string; html: string; text: string } = email;
  try {
    let { email: saved, fresh } = await store.queueEmail(email);
    logged = true;
    // Another request is sending this very email (a double click, two tabs). Wait for how that goes
    // instead of sending alongside it.
    for (let i = 0; !fresh && isBeingSent(saved) && i < SENDING_CHECKS; i++) {
      await new Promise((r) => setTimeout(r, SENDING_MS / SENDING_CHECKS));
      ({ email: saved, fresh } = await store.queueEmail(email));
    }
    if (!fresh) {
      if (saved.status === "sent" || saved.status === "fallback") return "sent";
      attempts = saved.attempts;
      // The first version, so Resend sees the same email under the same key.
      if (saved.html && saved.text) toSend = { subject: saved.subject, html: saved.html, text: saved.text };
    }
  } catch (err) {
    // The log is for safety. Losing it for a moment is no reason not to email.
    console.error(`[email] couldn't log ${email.key}`, err);
  }
  const result: SendResult = await sendEmail({ ...toSend, to: email.to, replyTo: email.replyTo, idempotencyKey: email.key });
  if (logged) {
    try {
      await store.updateEmail(
        email.key,
        result.sent
          ? { status: "sent", attempts: attempts + 1, providerId: result.id, error: null }
          : { status: "failed", attempts: attempts + 1, error: `${result.reason}${result.detail ? ` ${result.detail}` : ""}` },
      );
    } catch (err) {
      console.error(`[email] couldn't record the result of ${email.key}`, err);
    }
  }
  return result.sent ? "sent" : "failed";
}

/**
 * Tells Jimmy. `owner` says whether it's done; when `notice` comes back, the browser still has to send it.
 *   { owner: "sent", notice: null }     the server emailed him
 *   { owner: "browser", notice }        the browser sends it through FormSubmit
 *   { owner: "failed", notice: null }   nobody could send it now. It's logged, and tried again daily.
 *   { owner: "off", notice: null }      a demo or preview copy
 */
export interface OwnerDelivery {
  owner: "sent" | "browser" | "failed" | "off";
  notice: Notice | null;
}

export async function notifyOwner(key: string, notice: Notice): Promise<OwnerDelivery> {
  const id = `${key}:owner`;
  let failed = false;
  if (serverEmailOn()) {
    if ((await send({ key: id, audience: "owner", to: ownerEmail(), ...noticeEmail(notice) })) === "sent") return { owner: "sent", notice: null };
    failed = true;
  }
  if (formSubmitEnabled()) {
    // With an email already in the log, the browser reports back once FormSubmit has it, so the daily
    // job doesn't send Jimmy a second copy.
    return { owner: "browser", notice: failed ? { ...notice, ack: { key: id, sig: signCheck("email", id) } } : notice };
  }
  return { owner: failed ? "failed" : "off", notice: null };
}

/** Emails the customer. It never holds up or undoes what they booked. */
export async function emailCustomer(key: string, email: { to: string; subject: string; html: string; text: string }): Promise<EmailOutcome> {
  if (!customerEmailOn()) return "off";
  try {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    if ((await getBookingStore().countCustomerEmails(email.to, dayAgo)) >= CUSTOMER_EMAILS_PER_DAY) {
      console.warn(`[email] ${key}: that address already had ${CUSTOMER_EMAILS_PER_DAY} emails today, skipped`);
      return "failed";
    }
  } catch (err) {
    console.error("[email] couldn't check the daily limit", err);
  }
  return send({ key: `${key}:customer`, audience: "customer", replyTo: ownerEmail(), ...email });
}

/** The daily second chance for emails that didn't go. Returns how many went. */
export async function retryEmails(now = Date.now()): Promise<number> {
  if (!serverEmailOn()) return 0;
  const store = getBookingStore();
  const waiting = await store.unsentEmails(new Date(now - RETRY_FOR_DAYS * 24 * 60 * 60_000).toISOString());
  let sent = 0;
  for (const e of waiting) {
    if (!e.html || !e.text || e.attempts >= MAX_ATTEMPTS) continue;
    // Tried within the hour, or being sent right now.
    if (now - Date.parse(e.lastAttemptAt ?? e.createdAt) < RETRY_AFTER_MS) continue;
    if (e.audience === "customer" && !customerEmailOn()) continue;
    // No "you're booked" for a booking that's been cancelled since.
    const ref = /^booking:(KGG-[A-Z0-9]{5}):/.exec(e.key)?.[1];
    if (e.audience === "customer" && ref && (await store.findBooking(ref))?.status !== "confirmed") continue;
    if ((await send({ ...e, html: e.html, text: e.text })) === "sent") sent++;
  }
  return sent;
}
