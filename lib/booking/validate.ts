import { serviceRadius, serviceZips, stateForZip } from "@/content/area";
import { bookingRules, type BookingRules } from "@/content/booking";
import type { BookableService, ServiceId } from "@/content/catalog";
import { getPlanFrequency, type WindowFrequencyId } from "@/content/plans";
import { getPackage, type PackageId } from "@/content/pricing";
import { getWindowScope, getWindowSize, windowPrice, type WindowScopeId, type WindowSizeId } from "@/content/windows";
import { type AttributionInput, parseAttribution } from "@/lib/attribution/classify";
import { normalizeReferralCode } from "@/lib/referral/code";
import { isISODate } from "./dates";

// Shared by the server (authoritative) and the booking form (instant feedback).
// Messages are written to be shown next to the field as-is.

export interface BookingRequest {
  /** What's being booked. Missing means gutters, as before window cleaning existed. */
  services: BookableService[];
  packageId: string;
  rinse: boolean;
  date: string;
  slotId: string;
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  zip: string;
  notes: string;
  /** Honeypot. Real people never see or fill it. */
  company?: string;
  idempotencyKey?: string;
  /** The recurring plan they're signing up for, if any (content/plans.ts) */
  planFrequencyId?: string;
  /** Ticked "I agree to the Recurring Plan Terms". Required whenever there's a plan. */
  planTerms?: boolean;
  /**
   * The personal referral code from /referred/<code>: $30 off this cleaning (content/referral.ts).
   * The server looks it up, and the database uses it up with the booking, so it works once.
   */
  referralCode?: string;
  /** Window cleaning: home size and scope. Required when windows are booked. */
  windowSize?: string;
  windowScope?: string;
  /** "Unable to remove your screens?" note */
  screenNote?: string;
  /** "3-months" for quarterly windows, "" for one time */
  windowPlanId?: string;
  /**
   * What goes to Jimmy as a quote request with this booking: "guards", and "window" when the windows
   * have no set price. Never booked, and never in `services`.
   */
  quoteServices?: ServiceId[];
  /** How the visitor arrived (lib/attribution/capture.ts). Never required. */
  attribution?: unknown;
}

export interface CleanBookingRequest
  extends Omit<BookingRequest, "packageId" | "company" | "windowSize" | "windowScope" | "attribution" | "windowPlanId" | "quoteServices"> {
  /** Set when gutters are booked */
  packageId: PackageId | null;
  window: { size: Exclude<WindowSizeId, "large">; scope: WindowScopeId } | null;
  /** How often the windows are cleaned, booked or quoted. null: one time */
  windowFrequency: WindowFrequencyId | null;
  /** The quote request to file with the booking, if they also asked for something without a set price */
  quote: { services: ServiceId[]; window: { size: WindowSizeId; scope: WindowScopeId } | null } | null;
  screenNote: string;
  attribution: AttributionInput | null;
}

export type FieldErrors = Partial<Record<keyof BookingRequest, string>>;

export const PLAN_TERMS_ERROR = "Tick the box to agree to the recurring plan terms, or switch to a one-time cleaning.";
export const REFERRAL_LINK_ERROR = "That referral link isn't valid. Use the link Jimmy sent you, or call or text him.";

export const WINDOW_QUOTE_ERROR = "That window cleaning needs a quote first, so it can't be booked on a day. Send it as a quote request.";
/** Also used by quote requests (lib/requests/validate.ts) */
export const QUOTE_NOT_NEEDED_ERROR = "This window cleaning has a set price, so it can be booked on a day instead.";
export const SERVICES_ERROR = "Pick gutter cleaning, window cleaning, or both.";
export const REFERRAL_GUTTERS_ERROR = "The referral discount is for a gutter cleaning, so gutter cleaning has to be part of this booking.";

export const OUTSIDE_AREA_ERROR = `That ZIP is outside our area. We only work within ${serviceRadius.miles} miles of Jamison, in Pennsylvania.`;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IDEMPOTENCY_RE = /^[\w-]{8,80}$/;

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

/** A US number: 10 digits, and neither the area code nor the exchange starts with 0 or 1. */
export function isUsPhone(raw: string): boolean {
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(normalizePhone(raw));
}

export function formatPhone(digits: string): string {
  const d = normalizePhone(digits);
  if (d.length !== 10) return digits;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Trims, caps the length, and strips control characters. Newlines survive only if asked for. */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== "string") return "";
  const pattern = multiline ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g;
  return v.replace(pattern, " ").trim().slice(0, max);
}

export function cleanIdempotencyKey(v: unknown): string | undefined {
  return typeof v === "string" && IDEMPOTENCY_RE.test(v) ? v : undefined;
}

/** Contact + address fields only. Used per-step in the form. */
export function validateContact(input: Pick<BookingRequest, "name" | "email" | "phone" | "street" | "city" | "zip">): FieldErrors {
  const errors: FieldErrors = {};
  if (input.street.trim().length < 4) errors.street = "Add the street address of the house.";
  if (input.city.trim().length < 2) errors.city = "Which town is the house in?";
  if (!/^\d{5}$/.test(input.zip.trim())) errors.zip = "Five-digit ZIP, please.";
  // Jimmy can only do business in Pennsylvania (content/area.ts).
  else if (stateForZip(input.zip.trim()) !== "PA") errors.zip = "We only work in Pennsylvania, so we can't take this address.";
  // Only addresses inside the service area can book: the ZIPs in content/area.ts.
  else if (!serviceZips.has(input.zip.trim())) errors.zip = OUTSIDE_AREA_ERROR;
  if (input.name.trim().length < 2) errors.name = "Who should we ask for?";
  if (!isUsPhone(input.phone)) errors.phone = "A 10-digit phone number, in case we need to reach you on the day.";
  if (!EMAIL_RE.test(input.email.trim())) errors.email = "That email doesn't look right. Jimmy uses it to reach you about your booking.";
  return errors;
}

export function parseBookingRequest(
  body: unknown,
  rules: BookingRules = bookingRules,
): { ok: true; data: CleanBookingRequest } | { ok: false; errors: FieldErrors; spam?: boolean } {
  if (!body || typeof body !== "object") return { ok: false, errors: {} };
  const b = body as Record<string, unknown>;

  if (cleanText(b.company, 200)) return { ok: false, errors: {}, spam: true };

  const services = parseServices(b.services);
  const gutter = services.includes("gutter");
  const windowBooked = services.includes("window");
  // Quoted alongside the booking. A service is booked or quoted, never both.
  const askedQuotes = Array.isArray(b.quoteServices) ? (b.quoteServices as unknown[]) : [];
  const windowQuoted = !windowBooked && askedQuotes.includes("window");
  const windows = windowBooked || windowQuoted;
  const quoteServices: ServiceId[] = [...(windowQuoted ? (["window"] as const) : []), ...(askedQuotes.includes("guards") ? (["guards"] as const) : [])];

  const req: BookingRequest = {
    services,
    packageId: gutter ? cleanText(b.packageId, 40) : "",
    rinse: gutter && b.rinse === true,
    date: cleanText(b.date, 10),
    slotId: cleanText(b.slotId, 5),
    name: cleanText(b.name, 120),
    email: cleanText(b.email, 200).toLowerCase(),
    phone: cleanText(b.phone, 40),
    street: cleanText(b.street, 200),
    city: cleanText(b.city, 80),
    zip: cleanText(b.zip, 10),
    notes: cleanText(b.notes, 1000, true),
    idempotencyKey: cleanIdempotencyKey(b.idempotencyKey),
    // Anything unknown just means no plan.
    planFrequencyId: gutter ? getPlanFrequency(cleanText(b.planFrequencyId, 20))?.id : undefined,
    windowPlanId: windows && b.windowPlanId === "3-months" ? "3-months" : undefined,
    planTerms: b.planTerms === true,
    referralCode: normalizeReferralCode(b.referralCode) ?? undefined,
    windowSize: windows ? cleanText(b.windowSize, 20) : "",
    windowScope: windows ? cleanText(b.windowScope, 20) : "",
    screenNote: windows ? cleanText(b.screenNote, 500, true) : "",
  };

  const errors: FieldErrors = validateContact(req);
  if (!services.length) errors.services = SERVICES_ERROR;
  let window: CleanBookingRequest["window"] = null;
  let quotedWindow: { size: WindowSizeId; scope: WindowScopeId } | null = null;
  if (windows) {
    const size = getWindowSize(req.windowSize ?? "");
    const scope = getWindowScope(req.windowScope ?? "");
    if (!size) errors.windowSize = "Pick the size of the home for the windows.";
    if (!scope) errors.windowScope = "Pick exterior only, or interior.";
    // A large home, or a scope without a confirmed price, can only be quoted, never booked.
    const priced = size && scope ? windowPrice(size.id, scope.id) !== null : false;
    if (size && scope && windowQuoted) {
      if (priced) errors.windowSize = QUOTE_NOT_NEEDED_ERROR;
      else quotedWindow = { size: size.id, scope: scope.id };
    } else if (size && scope && !priced) errors.windowSize = WINDOW_QUOTE_ERROR;
    else if (size && scope) window = { size: size.id as Exclude<WindowSizeId, "large">, scope: scope.id };
  }
  if (req.referralCode && !gutter) errors.services = REFERRAL_GUTTERS_ERROR;
  // A code that can't be a code is refused here. Whether it exists, and is unused, is up to the database.
  if (b.referralCode != null && b.referralCode !== "" && !req.referralCode) errors.referralCode = REFERRAL_LINK_ERROR;
  if (gutter && !getPackage(req.packageId)) errors.packageId = "Pick the house type that fits best.";
  if (!isISODate(req.date)) errors.date = "Pick a day.";
  // In day-only mode the server chooses the slot, so anything the client sends is ignored.
  if (rules.scheduleMode === "day-only") req.slotId = "";
  else if (!rules.slots.some((s) => s.id === req.slotId)) errors.slotId = "Pick a start time.";
  // A plan renews automatically and is paid a year up front, so it needs the customer's explicit agreement.
  // Quoted windows have no price to agree to yet, so quarterly there is only a preference.
  if ((req.planFrequencyId || (window && req.windowPlanId)) && !req.planTerms) errors.planTerms = PLAN_TERMS_ERROR;

  if (Object.keys(errors).length) return { ok: false, errors };
  const { windowSize: _size, windowScope: _scope, windowPlanId, ...rest } = req;
  return {
    ok: true,
    data: {
      ...rest,
      packageId: gutter ? (req.packageId as PackageId) : null,
      window,
      windowFrequency: (windowPlanId as WindowFrequencyId | undefined) ?? null,
      quote: quoteServices.length ? { services: quoteServices, window: quotedWindow } : null,
      screenNote: req.screenNote ?? "",
      phone: normalizePhone(req.phone),
      attribution: parseAttribution(b.attribution),
    },
  };
}

/** The services list from a request. Anything unknown is dropped; nothing at all means gutters (older clients). */
export function parseServices(v: unknown): BookableService[] {
  if (v === undefined || v === null) return ["gutter"];
  if (!Array.isArray(v)) return [];
  const out: BookableService[] = [];
  for (const s of ["gutter", "window"] as const) if (v.includes(s)) out.push(s);
  return out;
}
