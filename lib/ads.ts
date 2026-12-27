// Google Ads measurement, set up by Jimmy. These IDs are public by design: they're in every page's HTML.
// The site has two existing Google tags and reports completed bookings to three conversion destinations:
//
//   account 18566097431 (2026-11-11)  container GTM-MVK64PHQ, loaded with gtm.js
//   account 18587142549 (2026-11-21)  Google tag GTM-N8CX448C, loaded with gtag.js as Google gave it
//   account 470-462-5831 (2026-12-26)  Google detected the existing tag; Book appointment conversion AW-18659286532
//
// - Both existing tags go in every page's <head>: app/layout.tsx.
// - All three conversion events fire once per booking on /booking-confirmed, where the booking form
//   sends people after a successful booking (components/booking/BookingConfirmed.tsx).
// - To stop sending a conversion to an account, remove its entry below. Only remove a tag if no remaining destination needs it.
//
// Only the real production site loads the tags, so preview deployments, local runs and tests never
// count as visits or conversions in Jimmy's Google Ads accounts. "Production" comes from lib/deploy.ts:
// automatic on Vercel, SITE_ENV=production on any other host.

import { deployEnv } from "./deploy";

/** Account 18566097431's Google Tag Manager container. */
export const GOOGLE_TAG_ID = "GTM-MVK64PHQ";
/** Account 18587142549's Google tag. */
export const GOOGLE_TAG_ID_2 = "GTM-N8CX448C";

/** Google's conversion event snippets, as given. The booking reference is added as transaction_id. */
export const BOOKING_CONVERSIONS = [
  // Account 18566097431: value 1.0 USD per booking
  { send_to: "AW-18566097431/YzNNCIGmpLUdEJfUgJVF", value: 1.0, currency: "USD" },
  // Account 18587142549, "Purchase (1)": Google's snippet sets no value
  { send_to: "AW-18587142549/dryfCLjY_rwdEJWThZ9F" },
  // Account 470-462-5831, "Book appointment": Google confirmed the existing Google tag is installed.
  { send_to: "AW-18659286532/PhogCLD82tUdEIS8uMFF", value: 1.0, currency: "USD" },
] as const;

type Env = Record<string, string | undefined>;

/** Server only. True on the live site: Vercel's production deployment, or SITE_ENV=production on any other host. */
export function googleTagOn(env: Env = process.env): boolean {
  return deployEnv(env) === "production";
}

/** The tags' own setup script, exactly as Google gives it, shared by both tags. */
export const GOOGLE_TAG_INLINE = `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GOOGLE_TAG_ID_2}');`;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

/**
 * Client only. Google's conversion event snippets, one per conversion destination, with the booking
 * reference as transaction_id so Google counts each booking once even if the page is reloaded or
 * reopened. A per-tab flag stops the same tab sending them twice in the first place.
 */
export function reportBookingConversion(ref: string): boolean {
  const flag = `kgg:conversion:${ref}`;
  try {
    if (sessionStorage.getItem(flag)) return false;
  } catch {
    // Storage blocked: Google's transaction_id still dedupes.
  }
  if (typeof window.gtag !== "function") return false;
  // Google Ads conversion events: once for each destination
  for (const conversion of BOOKING_CONVERSIONS) window.gtag("event", "conversion", { ...conversion, transaction_id: ref });
  try {
    sessionStorage.setItem(flag, "1");
  } catch {
    // ignore
  }
  return true;
}
