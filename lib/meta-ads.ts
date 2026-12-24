// Website booking measurement for Keystone Gutter Glow's Meta ad account.
// The Pixel ID is public. Only the live site, eligible public routes, and a visitor's
// affirmative Meta measurement choice may load the Pixel. No form fields or booking
// details are sent as event parameters.
import { deployEnv } from "./deploy";

export const META_PIXEL_ID = "1871894947268162";
export const META_CONSENT_KEY = "kgg:meta-measurement";
export const META_PIXEL_READY = "kgg:meta-pixel-ready";

type Env = Record<string, string | undefined>;
export type MetaConsent = "allow" | "deny";
type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export function metaPixelOn(env: Env = process.env): boolean {
  return deployEnv(env) === "production";
}

// Keep visits to order/check links, referral codes, and other non-campaign pages out of Meta.
// A URL may include the service selection or ad attribution. Avoid sending arbitrary query
// parameters, which could contain a customer's personal details.
export function metaPageAllowed(host: string, path: string, search = ""): boolean {
  if (host !== "www.keystonegutterglow.com" && host !== "keystonegutterglow.com") return false;
  if (!["/", "/gutter-cleaning", "/gutters", "/booking", "/booking-confirmed"].includes(path)) return false;
  if (path === "/booking-confirmed" && search) return false;
  const allowed = new Set(["service", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "fbclid", "gclid", "wbraid", "gbraid"]);
  return [...new URLSearchParams(search).keys()].every((key) => allowed.has(key));
}

export function globalPrivacyControlOn(): boolean {
  return typeof navigator !== "undefined" &&
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

let temporaryChoice: MetaConsent | null = null;

export function getMetaConsent(): MetaConsent | null {
  if (globalPrivacyControlOn()) return "deny";
  try {
    const stored = window.localStorage.getItem(META_CONSENT_KEY);
    return stored === "allow" || stored === "deny" ? stored : null;
  } catch {
    return temporaryChoice;
  }
}

export function setMetaConsent(choice: MetaConsent): MetaConsent {
  const next = globalPrivacyControlOn() ? "deny" : choice;
  temporaryChoice = next;
  try {
    window.localStorage.setItem(META_CONSENT_KEY, next);
  } catch {
    // Storage blocked: remember the visitor's choice for this page only.
  }
  return next;
}

let initialized = false;
let active = false;
let lastPage: string | null = null;

function installPixel(): Fbq {
  if (window.fbq) return window.fbq;
  // Meta's queue bootstrap, adapted for TypeScript and called only after consent.
  const fbq: Fbq = (...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue?.push(args);
  };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return fbq;
}

export function syncMetaPixel(enabled: boolean): boolean {
  if (typeof window === "undefined") return false;
  const { hostname, pathname, search } = window.location;
  if (!enabled || getMetaConsent() !== "allow" || !metaPageAllowed(hostname, pathname, search)) {
    if (active) window.fbq?.("consent", "revoke");
    active = false;
    lastPage = null;
    return false;
  }
  const fbq = installPixel();
  if (!active) fbq("consent", "grant");
  if (!initialized) {
    // Don't turn form fields or generic button clicks into automatic events.
    fbq("set", "autoConfig", false, META_PIXEL_ID);
    fbq("init", META_PIXEL_ID);
    initialized = true;
  }
  active = true;
  const page = pathname + search;
  if (page !== lastPage) {
    fbq("trackSingle", META_PIXEL_ID, "PageView");
    lastPage = page;
  }
  return true;
}

// Session-based deduplication matches the booking confirmation itself, which stays
// in this browser tab. The reference is used only as a local key, never sent to Meta.
const sent = new Set<string>();

export function reportMetaBooking(ref: string, demo: boolean): boolean {
  if (demo || !ref || !active || typeof window === "undefined" ||
      getMetaConsent() !== "allow" || !window.fbq) return false;
  const { hostname, pathname, search } = window.location;
  if (pathname !== "/booking-confirmed" || !metaPageAllowed(hostname, pathname, search)) return false;
  const key = `kgg:meta-schedule:${ref}`;
  if (sent.has(key)) return false;
  try {
    if (window.sessionStorage.getItem(key)) return false;
  } catch {
    // Storage unavailable: the page's in-memory guard still prevents repeats.
  }
  window.fbq("trackSingle", META_PIXEL_ID, "Schedule");
  sent.add(key);
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // ignore
  }
  return true;
}
