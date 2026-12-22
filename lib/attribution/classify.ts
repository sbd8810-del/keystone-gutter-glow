import {
  aiHosts,
  aiSources,
  ATTRIBUTION_SITE,
  type Channel,
  emailHosts,
  organicChannels,
  ownHosts,
  paidClickIds,
  paidMediums,
  paidSources,
  searchHosts,
  socialHosts,
  trackedClickIds,
} from "@/content/attribution";

// Works out where an inquiry came from. Shared by the browser (which records visits) and the server
// (which re-checks everything it's sent and decides the channel). Pure functions, no storage.

export const UTM_KEYS = ["source", "medium", "campaign", "term", "content"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

/** One arrival on the site from outside it. */
export interface Touch {
  /** ISO time */
  at: string;
  /** The page they landed on: a path, with no query string, and personal codes masked */
  landing: string;
  /** The referring site's host name only, "" for none. Never the full referring URL. */
  ref: string;
  utm: Partial<Record<UtmKey, string>>;
  /** Names of ad and platform click ids present in the landing URL (never their values) */
  clicks: string[];
}

/** What the browser sends with a form: the first arrival it remembers, and the latest one. */
export interface AttributionInput {
  v: 1;
  first: Touch;
  last: Touch;
}

/** What's stored with a booking or request. */
export interface Attribution {
  v: 1;
  site: string;
  first: Touch | null;
  last: Touch | null;
  /** Booked with a referral-program code */
  referralCode: boolean;
  channel: Channel;
  organic: boolean;
  /** One line on how the channel was decided, for whoever reads the record */
  why: string;
}

const HOST_RE = /^[a-z0-9.-]{1,253}$/;
const MAX_UTM = 100;

const matchesHost = (host: string, list: readonly string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));
const isGoogleSearch = (host: string) =>
  /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) && !/^(mail|docs|drive|accounts|gemini|bard)\./.test(host);

export function isOwnHost(host: string, current = ""): boolean {
  const h = host.toLowerCase();
  return !!h && (h === current.toLowerCase() || matchesHost(h, ownHosts));
}

/** A path with referral codes and check links masked, so a stored landing page names nobody. */
export function maskPath(path: string): string {
  const p = (path.split(/[?#]/)[0] || "/").slice(0, 200);
  return p.replace(/^\/referred\/[^/]+/, "/referred/[code]").replace(/^\/check\/.*/, "/check/[link]");
}

/** Builds a touch from a page address and document.referrer. Used in the browser. */
export function touchFrom(href: string, referrer: string, at = new Date().toISOString()): Touch {
  const url = new URL(href);
  let ref = "";
  try {
    ref = referrer ? new URL(referrer).hostname.toLowerCase() : "";
  } catch {
    ref = "";
  }
  if (isOwnHost(ref, url.hostname)) ref = "";
  const utm: Touch["utm"] = {};
  for (const k of UTM_KEYS) {
    const v = url.searchParams.get(`utm_${k}`);
    if (v) utm[k] = v.slice(0, MAX_UTM);
  }
  const params = new Set([...url.searchParams.keys()].map((k) => k.toLowerCase()));
  return { at, landing: maskPath(url.pathname), ref, utm, clicks: trackedClickIds.filter((c) => params.has(c)) };
}

/** True when a touch is a new arrival worth remembering: from another site, or a tagged link. */
export function isArrival(t: Touch): boolean {
  return !!t.ref || Object.keys(t.utm).length > 0 || t.clicks.length > 0;
}

// ---------------------------------------------------------------- server side

function cleanString(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}

function cleanTouch(raw: unknown): Touch | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const at = cleanString(t.at, 40);
  if (!at || Number.isNaN(Date.parse(at))) return null;
  const landing = cleanString(t.landing, 200);
  const ref = cleanString(t.ref, 253).toLowerCase();
  const utm: Touch["utm"] = {};
  const rawUtm = t.utm && typeof t.utm === "object" ? (t.utm as Record<string, unknown>) : {};
  for (const k of UTM_KEYS) {
    const v = cleanString(rawUtm[k], MAX_UTM);
    if (v) utm[k] = v;
  }
  const clicks = Array.isArray(t.clicks) ? trackedClickIds.filter((c) => (t.clicks as unknown[]).includes(c)) : [];
  return {
    at: new Date(at).toISOString(),
    landing: landing.startsWith("/") ? maskPath(landing) : "/",
    ref: HOST_RE.test(ref) ? ref : "",
    utm,
    clicks,
  };
}

/** The browser's attribution, checked field by field. Anything malformed is dropped, never guessed. */
export function parseAttribution(raw: unknown): AttributionInput | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const first = cleanTouch(a.first);
  const last = cleanTouch(a.last) ?? first;
  return first && last ? { v: 1, first, last } : null;
}

/** The channel of one arrival. */
export function touchChannel(t: Touch): Channel {
  const medium = (t.utm.medium ?? "").toLowerCase();
  const source = (t.utm.source ?? "").toLowerCase();
  if (t.clicks.some((c) => (paidClickIds as readonly string[]).includes(c))) return "paid";
  if (paidMediums.includes(medium) || paidSources.includes(source)) return "paid";
  if (aiSources.includes(source) || (t.ref && matchesHost(t.ref, aiHosts))) return "ai_assistant";
  if (medium === "email" || medium === "newsletter" || (t.ref && matchesHost(t.ref, emailHosts))) return "email";
  if (medium === "organic") return "organic_search";
  if (medium === "social" || medium === "social-organic" || medium === "organic_social") return "organic_social";
  if (t.ref && (isGoogleSearch(t.ref) || matchesHost(t.ref, searchHosts))) return "organic_search";
  if (t.ref && matchesHost(t.ref, socialHosts)) return "organic_social";
  // A tagged link we can't place, like a flyer's QR code: tracked, but not called organic.
  if (Object.keys(t.utm).length) return "campaign_other";
  if (t.ref) return "web_referral";
  return "direct";
}

const describe = (t: Touch) =>
  [t.ref ? `from ${t.ref}` : "no referrer", Object.keys(t.utm).length ? `utm ${JSON.stringify(t.utm)}` : "", t.clicks.length ? `click ids ${t.clicks.join(",")}` : "", `landed on ${t.landing}`]
    .filter(Boolean)
    .join(", ");

/**
 * Decides the channel for an inquiry, cautiously:
 *  - no record at all (storage blocked, scripts off): "none"
 *  - an ad at ANY point, first visit or latest: "paid"
 *  - a referral-program code: "referral_program"
 *  - otherwise the first visit's channel, unless that was direct and the latest visit says more
 * Only the channels in content/attribution.ts `organicChannels` count as organic.
 */
export function classify(input: AttributionInput | null, opts: { referralCode?: boolean } = {}): Attribution {
  const base = { v: 1 as const, site: ATTRIBUTION_SITE, first: input?.first ?? null, last: input?.last ?? null, referralCode: !!opts.referralCode };
  const done = (channel: Channel, why: string): Attribution => ({ ...base, channel, organic: organicChannels.includes(channel), why });

  if (!input) return done("none", "No visit was recorded in the browser.");
  const firstCh = touchChannel(input.first);
  const lastCh = touchChannel(input.last);
  if (firstCh === "paid" || lastCh === "paid") {
    return done("paid", `Came through an ad (${firstCh === "paid" ? `first visit ${describe(input.first)}` : `latest visit ${describe(input.last)}`}).`);
  }
  if (opts.referralCode || input.first.landing.startsWith("/referred") || input.last.landing.startsWith("/referred")) {
    return done("referral_program", "Booked through a referral-program link.");
  }
  if (firstCh === "direct" && lastCh !== "direct") return done(lastCh, `First visit had no source; latest visit ${describe(input.last)}.`);
  return done(firstCh, `First visit ${describe(input.first)}.`);
}
