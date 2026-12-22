import { getPlanFrequency } from "@/content/plans";
import type { NewPlan } from "./types";

// What a booking costs and when it's paid, worked out from what was saved. The confirmation page, the
// customer's email and Jimmy's email all use this, so they can't disagree.

export interface BookingMoney {
  /** This visit's gutter cleaning after any discount, or null without one */
  gutter: number | null;
  window: number | null;
  /** This visit */
  visit: number;
  /** One gutter cleaning at the plan price, before any referral discount */
  gutterPerVisit: number | null;
  /** First plan year of everything on the plan, less any referral discount. null without a plan. */
  year: number | null;
  gutterYear: number | null;
  windowYear: number | null;
  /** The part of this visit that isn't on the plan */
  oneTime: number;
  /** The invoice after this visit: the plan year plus anything one-time, or just the visit */
  invoice: number;
}

export function bookingMoney(
  b: { priceDollars: number; packageId: string | null; window?: { priceDollars: number } | null },
  plan: Pick<NewPlan, "gutterFrequency" | "windowFrequency"> | null,
  referralOff = 0,
): BookingMoney {
  const window = b.window ? b.window.priceDollars : null;
  const gutter = b.packageId ? b.priceDollars - (window ?? 0) : null;
  const gutterPerVisit = gutter === null ? null : gutter + referralOff;
  const perYear = (id: string | null) => (id ? (getPlanFrequency(id)?.perYear ?? 0) : 0);
  const gutterYear = plan?.gutterFrequency && gutterPerVisit !== null ? gutterPerVisit * perYear(plan.gutterFrequency) - referralOff : null;
  const windowYear = plan?.windowFrequency && window !== null ? window * perYear(plan.windowFrequency) : null;
  const year = gutterYear === null && windowYear === null ? null : (gutterYear ?? 0) + (windowYear ?? 0);
  const oneTime = (gutterYear === null ? (gutter ?? 0) : 0) + (windowYear === null ? (window ?? 0) : 0);
  return { gutter, window, visit: b.priceDollars, gutterPerVisit, year, gutterYear, windowYear, oneTime, invoice: (year ?? 0) + oneTime };
}
