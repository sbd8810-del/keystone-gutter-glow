import { bookingRules, type BookingRules } from "@/content/booking";
import { getPlanFrequency, planRules, type PlanFrequency } from "@/content/plans";
import { getPackage } from "@/content/pricing";
import { quoteFor, windowQuoteFor, type Quote, type WindowQuote } from "@/content/quote";
import { referralRewards } from "@/content/referral";
import { windowPrice } from "@/content/windows";
import { classify } from "@/lib/attribution/classify";
import { bookingNotice } from "@/lib/notify/formsubmit";
import { emailCustomer, notifyOwner, type EmailOutcome, type OwnerDelivery } from "@/lib/notify/outbox";
import { bookingEmail } from "@/lib/notify/templates";
import { reserveVisits, type Reserved } from "@/lib/plan/visits";
import { makeRef } from "@/lib/refs";
import { newLead } from "@/lib/requests/lead";
import { checkDate, dayDetail, firstOpening, rangeSummary } from "./availability";
import { addDays, diffDays, formatLong, todayIn } from "./dates";
import { getBookingStore } from "./store";
import type { BookingRecord, CreateResult, DayDetail, DaySummary, ISODate, LeadRecord, NewPlan, PlanRecord } from "./types";
import { normalizePhone, type CleanBookingRequest } from "./validate";

// What the API routes call. Each function reads "today" in the business time zone, asks
// the store for taken slots, and applies the rules in availability.ts.

export function today(rules: BookingRules = bookingRules): ISODate {
  return todayIn(rules.timeZone);
}

export async function getDay(date: ISODate, rules: BookingRules = bookingRules): Promise<DayDetail> {
  const taken = await getBookingStore().listTaken(date, date);
  return dayDetail(
    date,
    taken.map((t) => t.slotId),
    today(rules),
    rules,
  );
}

export async function getRange(from: ISODate, to: ISODate, rules: BookingRules = bookingRules): Promise<DaySummary[]> {
  const taken = await getBookingStore().listTaken(from, to);
  return rangeSummary(from, to, taken, today(rules), rules);
}

export async function getNextOpening(rules: BookingRules = bookingRules) {
  const t = today(rules);
  const taken = await getBookingStore().listTaken(t, addDays(t, rules.horizonDays));
  return firstOpening(taken, t, rules);
}

export const MAX_RANGE_DAYS = 62;

export function isRangeOk(from: ISODate, to: ISODate): boolean {
  const span = diffDays(to, from);
  return span >= 0 && span <= MAX_RANGE_DAYS;
}

export type CreateOutcome =
  | {
      ok: true;
      booking: BookingRecord;
      /** The recurring plan it started, with the later visits already reserved */
      plan: PlanRecord | null;
      reserved: Reserved;
      /** The quote request filed with it */
      lead: LeadRecord | null;
      /** Whether Jimmy has been told, and the notice for the browser to send if the server didn't */
      delivery: OwnerDelivery;
      customerEmail: EmailOutcome;
      /** The referral discount on this cleaning, 0 if none */
      referralOff: number;
      /** Who referred them, from the referral the code belongs to */
      referredBy: string | null;
    }
  /** The referral code doesn't exist, was already used, or isn't for this person */
  | { ok: false; status: 410; code: "referral_invalid" | "referral_used" | "referral_self" | "referral_not_friend"; message: string }
  | { ok: false; status: 409 | 422; code: "slot_taken" | "day_full" | "date_unavailable"; message: string; day: DayDetail };

/** The plan line kept in a booking's notes: the plan, its prices, and the terms version agreed to. */
export function planNote(plan: Pick<PlanFrequency, "label">, q: Quote, needsQuote: boolean): string {
  const from = needsQuote ? "from " : "";
  return (
    `Recurring plan: ${plan.label}, ${planRules.discountPercent}% off (${from}$${q.perCleaning} a cleaning instead of $${q.regular}; ` +
    `${from}$${q.firstYear} for the year, paid up front after the first cleaning${q.referralOff ? `, after the $${q.referralOff} referral discount` : ""}). ` +
    `Agreed to the Recurring Plan Terms (version ${planRules.termsVersion}).`
  );
}

/** The same for quarterly window cleaning. */
export function windowPlanNote(plan: Pick<PlanFrequency, "label">, q: WindowQuote): string {
  return (
    `Recurring window plan: ${plan.label}, ${planRules.discountPercent}% off ($${q.perCleaning} a cleaning instead of $${q.regular}; ` +
    `$${q.planYear} for the year, paid up front after the first cleaning). Agreed to the Recurring Plan Terms (version ${planRules.termsVersion}).`
  );
}

/**
 * Reserves a plan's later visits. The booking and the plan are already saved, so trouble here never
 * undoes them: the daily job finishes the job (lib/maintenance.ts).
 */
export async function reserveOrLater(plan: PlanRecord | null, first: BookingRecord, day: ISODate, rules: BookingRules = bookingRules): Promise<Reserved> {
  if (!plan || plan.status !== "active") return { visits: [], missing: [] };
  try {
    return await reserveVisits(plan, first, day, rules);
  } catch (err) {
    console.error(`[plans] ${plan.ref}: couldn't reserve visits now`, err);
    return { visits: [], missing: [] };
  }
}

type ReferralRefusal = "referral_invalid" | "referral_used" | "referral_self" | "referral_not_friend";

function referralRefused(code: ReferralRefusal, friendName = ""): CreateOutcome {
  const first = friendName.trim().split(/\s+/)[0] || "the person who was referred";
  const messages: Record<ReferralRefusal, string> = {
    referral_used: "This referral link has already been used for a booking, so it can't take $30 off again.",
    referral_invalid: "That referral link isn't valid.",
    referral_self: "This referral link can't be used by the person who made the referral.",
    referral_not_friend: `This referral link is for ${first}. Book with the mobile number or email the referral was made with.`,
  };
  return { ok: false, status: 410, code, message: messages[code] };
}

export async function createBooking(req: CleanBookingRequest, rules: BookingRules = bookingRules): Promise<CreateOutcome> {
  // Gutters, windows or both on one visit. validate.ts has already made sure each part is complete,
  // and that the window part has a price (anything else is a quote request, lib/requests).
  const pkg = req.packageId ? getPackage(req.packageId) : undefined;
  const windowPlan = req.window && req.windowFrequency ? getPlanFrequency(req.windowFrequency) : undefined;
  const wq = req.window ? windowQuoteFor(windowPrice(req.window.size, req.window.scope)!, windowPlan?.id) : null;
  const windowJob = req.window && wq ? { ...req.window, priceDollars: wq.perCleaning } : null;
  const dateCheck = checkDate(req.date, today(rules), rules);
  if (!dateCheck.ok) {
    return {
      ok: false,
      status: 422,
      code: "date_unavailable",
      message: "That day can't be booked anymore. Pick another one.",
      day: await getDay(req.date, rules),
    };
  }

  const plan = pkg && req.planFrequencyId ? getPlanFrequency(req.planFrequencyId) : undefined;
  const store = getBookingStore();
  // A referral code has to belong to a real referral; who referred them comes from that, not from
  // the browser. Whether it's still unused is checked again by the store as it books (a retry of
  // the booking that used it gets that booking back).
  const referral = req.referralCode ? await store.findReferral(req.referralCode) : null;
  if (req.referralCode && !referral) return referralRefused("referral_invalid");
  // The link is for the friend it was made for: the booking has to use the phone number or email the
  // referrer gave for them. And nobody can use their own referral to get both the $30 and the thank-you.
  if (referral) {
    const phone = normalizePhone(req.phone);
    const email = req.email.trim().toLowerCase();
    if ((referral.referrerPhone && phone === referral.referrerPhone) || (referral.referrerEmail && email === referral.referrerEmail)) {
      return referralRefused("referral_self");
    }
    const forFriend = (referral.friendPhone && phone === referral.friendPhone) || (referral.friendEmail && email === referral.friendEmail);
    if (!forFriend) return referralRefused("referral_not_friend", referral.friendName);
  }
  // A plan's cleanings are 10% off, this first one included, and a referral takes $30 off this
  // cleaning. The server works the price out itself (content/quote.ts).
  const q = pkg ? quoteFor(pkg, req.rinse, plan?.id, !!referral) : null;
  const from = pkg?.needsQuote ? "from " : "";
  const attribution = classify(req.attribution, { referralCode: !!referral });
  const newPlan: NewPlan | undefined =
    plan || windowPlan
      ? {
          ref: makeRef("KGP"),
          gutterFrequency: plan?.id ?? null,
          windowFrequency: windowPlan ? req.windowFrequency : null,
          gutterDollars: plan && q ? q.perCleaning : null,
          windowDollars: windowPlan && wq ? wq.perCleaning : null,
          termsVersion: planRules.termsVersion,
        }
      : undefined;
  // Anything without a set price goes to Jimmy as a quote request, saved together with the booking.
  const lead = req.quote
    ? newLead({
        ...req,
        kind: req.quote.services.includes("guards") ? "guards" : "quote",
        services: req.quote.services,
        packageId: null,
        rinse: false,
        window: req.quote.window,
        attribution,
      })
    : undefined;
  const attempt = (slotId: string) =>
    store.create(
      {
        ref: makeRef("KGG"),
        date: req.date,
        slotId,
        services: req.services,
        packageId: pkg?.id ?? null,
        rinse: !!pkg && req.rinse,
        window: windowJob,
        screenNote: req.screenNote,
        // The visit's total: the gutter cleaning after any plan or referral discount, plus the windows.
        priceDollars: (q?.thisCleaning ?? 0) + (windowJob?.priceDollars ?? 0),
        priceIsEstimate: !!pkg?.needsQuote,
        customer: { name: req.name, email: req.email, phone: req.phone },
        address: { street: req.street, city: req.city, zip: req.zip },
        // The plan, and the version of the terms the customer agreed to, are kept with the booking as the record.
        // So are a referral and who made it, since that's who Jimmy owes a thank-you once this house is cleaned.
        notes: [
          referral && q
            ? `Referral ${referral.code}: $${q.referralOff} off this cleaning (regular ${from}$${q.perCleaning}), referred by ${referral.referrerName}, ` +
              `who chose ${referralRewards[referral.reward].label}. Their thank-you is due once this house is fully cleaned.`
            : "",
          plan && q && pkg ? planNote(plan, q, pkg.needsQuote) : "",
          windowPlan && wq ? windowPlanNote(windowPlan, wq) : "",
          req.notes,
        ]
          .filter(Boolean)
          .join(" "),
        idempotencyKey: req.idempotencyKey,
        attribution,
      },
      rules.maxJobsPerDay,
      { referralCode: referral?.code, plan: newPlan, lead },
    );

  let result: CreateResult;
  if (rules.scheduleMode === "day-only") {
    // The customer only chose a day, so file the job under the first free slot. If a slot
    // goes between the check and the insert, the store refuses it and the next one is tried.
    result = { ok: false, reason: "day_full" };
    for (const slot of rules.slots) {
      result = await attempt(slot.id);
      if (result.ok || result.reason !== "slot_taken") break;
    }
    if (!result.ok && result.reason === "slot_taken") result = { ok: false, reason: "day_full" };
  } else {
    result = await attempt(req.slotId);
  }

  if (result.ok) {
    const { booking, plan: savedPlan, lead: savedLead } = result;
    const referralOff = q?.referralOff ?? 0;
    const reserved = await reserveOrLater(savedPlan, booking, today(rules), rules);
    // A repeat of the same request runs through here too. The email log makes sure nothing the server
    // sends goes twice; a FormSubmit notice goes back again, because if the first answer was lost on the
    // way, this is its only chance.
    const [delivery, customerEmail] = await Promise.all([
      notifyOwner(
        `booking:${booking.ref}`,
        bookingNotice(booking, rules, {
          plan: savedPlan,
          visits: reserved.visits,
          missing: reserved.missing,
          lead: savedLead,
          notes: req.notes,
          referral: referral ? { by: referral.referrerName, off: referralOff, code: referral.code, reward: referral.reward } : undefined,
        }),
      ),
      emailCustomer(`booking:${booking.ref}`, {
        to: booking.customer.email,
        ...bookingEmail({ booking, plan: savedPlan, visits: reserved.visits, lead: savedLead, referralOff }),
      }),
    ]);
    return {
      ok: true,
      booking,
      plan: savedPlan,
      reserved,
      lead: savedLead,
      delivery,
      customerEmail,
      referralOff,
      referredBy: referral?.referrerName ?? null,
    };
  }
  if (result.reason === "plan_cancelled") throw new Error("a first booking can't belong to a cancelled plan");
  if (result.reason === "referral_invalid" || result.reason === "referral_used") return referralRefused(result.reason);

  const slot = rules.slots.find((s) => s.id === req.slotId);
  return {
    ok: false,
    status: 409,
    code: result.reason,
    message:
      result.reason === "slot_taken"
        ? `Someone just booked ${slot?.label ?? "that time"}. Here's what's still open that day.`
        : "That day just filled up. Pick another day.",
    day: await getDay(req.date, rules),
  };
}
