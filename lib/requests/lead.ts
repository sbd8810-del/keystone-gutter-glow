import { guardGuarantee } from "@/content/guards";
import type { WindowFrequencyId } from "@/content/plans";
import { getPackage, totalFor, type PackageId } from "@/content/pricing";
import type { ServiceId } from "@/content/catalog";
import type { WindowScopeId, WindowSizeId } from "@/content/windows";
import type { Attribution } from "@/lib/attribution/classify";
import type { LeadKind, NewLead } from "@/lib/booking/types";
import { makeRef } from "@/lib/refs";

/** A quote request ready to save, on its own (/api/requests) or together with a booking (/api/bookings). */
export function newLead(
  r: {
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
    attribution: Attribution | null;
    idempotencyKey?: string;
  },
  now = new Date(),
): NewLead {
  const pkg = r.packageId ? getPackage(r.packageId) : undefined;
  return {
    ref: makeRef("KGR"),
    kind: r.kind,
    services: r.services,
    packageId: r.packageId,
    rinse: r.rinse,
    window: r.window,
    windowFrequency: r.window ? r.windowFrequency : null,
    knownPriceDollars: pkg ? totalFor(pkg, r.rinse) : null,
    customer: { name: r.name, email: r.email, phone: r.phone },
    address: { street: r.street, city: r.city, zip: r.zip },
    notes: r.notes,
    screenNote: r.window ? r.screenNote : "",
    // The guarantee clock starts when the request is saved.
    respondBy: r.kind === "guards" ? new Date(now.getTime() + guardGuarantee.hours * 3_600_000).toISOString() : null,
    attribution: r.attribution,
    idempotencyKey: r.idempotencyKey,
  };
}
