import type { ServiceId } from "@/content/catalog";
import { guardInterests } from "@/content/guards";
import type { WindowFrequencyId } from "@/content/plans";
import { getPackage, type PackageId } from "@/content/pricing";
import { getWindowScope, getWindowSize, windowPrice, type WindowScopeId, type WindowSizeId } from "@/content/windows";
import { type AttributionInput, parseAttribution } from "@/lib/attribution/classify";
import { cleanIdempotencyKey, cleanText, normalizePhone, QUOTE_NOT_NEEDED_ERROR, validateContact } from "@/lib/booking/validate";
import type { LeadKind } from "@/lib/booking/types";

// Quote and gutter guard requests: the things that can't be booked on a day. Shared by the server
// (authoritative) and the forms (instant feedback). Same contact rules as a booking, including the
// service area: the address has to be one we work at.

export interface RequestFields {
  kind: LeadKind;
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  zip: string;
  notes: string;
  /** "quote": the services being quoted, "gutter" and/or "window". "guards": the extra interests. */
  services: string[];
  packageId?: string;
  rinse?: boolean;
  windowSize?: string;
  windowScope?: string;
  /** "3-months" when they'd like the windows done quarterly */
  windowPlanId?: string;
  screenNote?: string;
  /** Honeypot */
  company?: string;
  idempotencyKey?: string;
  attribution?: unknown;
}

export type RequestErrors = Partial<Record<keyof RequestFields, string>>;

export interface CleanRequest {
  kind: LeadKind;
  services: ServiceId[];
  packageId: PackageId | null;
  rinse: boolean;
  window: { size: WindowSizeId; scope: WindowScopeId } | null;
  windowFrequency: WindowFrequencyId | null;
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  zip: string;
  notes: string;
  screenNote: string;
  idempotencyKey?: string;
  attribution: AttributionInput | null;
}

export function parseRequest(body: unknown): { ok: true; data: CleanRequest } | { ok: false; errors: RequestErrors; spam?: boolean } {
  if (!body || typeof body !== "object") return { ok: false, errors: {} };
  const b = body as Record<string, unknown>;
  if (cleanText(b.company, 200)) return { ok: false, errors: {}, spam: true };

  const kind: LeadKind | null = b.kind === "quote" || b.kind === "guards" ? b.kind : null;
  if (!kind) return { ok: false, errors: { kind: "Unknown request." } };
  const asked = Array.isArray(b.services) ? (b.services as unknown[]) : [];

  const contact = {
    name: cleanText(b.name, 120),
    email: cleanText(b.email, 200).toLowerCase(),
    phone: cleanText(b.phone, 40),
    street: cleanText(b.street, 200),
    city: cleanText(b.city, 80),
    zip: cleanText(b.zip, 10),
  };
  const errors: RequestErrors = validateContact(contact);

  let services: ServiceId[];
  let packageId: PackageId | null = null;
  let rinse = false;
  let window: CleanRequest["window"] = null;
  let screenNote = "";

  if (kind === "guards") {
    // Gutter guards, plus whatever else they said they're interested in.
    services = ["guards", ...guardInterests.map((i) => i.id).filter((id) => asked.includes(id))];
    // From the booking form, windows come with the home's size and which side of the glass.
    const size = getWindowSize(cleanText(b.windowSize, 20));
    const scope = getWindowScope(cleanText(b.windowScope, 20));
    if (services.includes("window") && size && scope) {
      window = { size: size.id, scope: scope.id };
      screenNote = cleanText(b.screenNote, 500, true);
    }
  } else {
    services = (["gutter", "window"] as const).filter((s) => asked.includes(s));
    if (!services.includes("window")) errors.services = "A quote request is for window cleaning.";
    if (services.includes("gutter")) {
      const pkg = getPackage(cleanText(b.packageId, 40));
      if (!pkg) errors.packageId = "Pick the house type that fits best.";
      else packageId = pkg.id;
      rinse = b.rinse === true;
    }
    const size = getWindowSize(cleanText(b.windowSize, 20));
    const scope = getWindowScope(cleanText(b.windowScope, 20));
    if (!size) errors.windowSize = "Pick the size of the home for the windows.";
    if (!scope) errors.windowScope = "Pick exterior only, or interior.";
    if (size && scope) {
      // Only jobs without a price are quoted. Anything with one is booked on a day.
      if (windowPrice(size.id, scope.id) !== null) errors.windowSize = QUOTE_NOT_NEEDED_ERROR;
      else window = { size: size.id, scope: scope.id };
    }
    screenNote = cleanText(b.screenNote, 500, true);
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      kind,
      services,
      packageId,
      rinse,
      window,
      windowFrequency: window && b.windowPlanId === "3-months" ? "3-months" : null,
      ...contact,
      phone: normalizePhone(contact.phone),
      notes: cleanText(b.notes, 1000, true),
      screenNote,
      idempotencyKey: cleanIdempotencyKey(b.idempotencyKey),
      attribution: parseAttribution(b.attribution),
    },
  };
}
