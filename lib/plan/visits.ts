import { bookingRules, type BookingRules } from "@/content/booking";
import type { BookableService } from "@/content/catalog";
import { planInterval, planRules } from "@/content/plans";
import { checkDate, groupTaken } from "@/lib/booking/availability";
import { addDays, addMonthsSameDay } from "@/lib/booking/dates";
import { getBookingStore } from "@/lib/booking/store";
import type { BookingRecord, ISODate, PlanRecord, PlanVisit } from "@/lib/booking/types";
import { makeRef } from "@/lib/refs";

// The later visits of a recurring plan. They're reserved as ordinary bookings, so they take a place on
// their day and the daily cap holds. The next 12 months are kept reserved: once when the plan starts,
// then topped up every day (lib/maintenance.ts) until the plan is cancelled.
//
// Each visit is aimed at the same day of the month as the first one, 3, 6, 9… months on. If that day is
// a Sunday, a day off or full, it goes to the nearest open day, up to two weeks either way.

const SEARCH_DAYS = 14;

/** Months after the first visit that have a visit, 1 to `through`. A month due for both services is one visit. */
export function visitMonths(plan: Pick<PlanRecord, "gutterFrequency" | "windowFrequency">, through: number): number[] {
  const intervals = [plan.gutterFrequency, plan.windowFrequency].filter((f) => f !== null).map(planInterval);
  const months: number[] = [];
  for (let m = 1; m <= through; m++) if (intervals.some((i) => m % i === 0)) months.push(m);
  return months;
}

/** What's done at a visit this many months after the first. */
export function visitServices(plan: Pick<PlanRecord, "gutterFrequency" | "windowFrequency">, month: number): BookableService[] {
  const out: BookableService[] = [];
  if (plan.gutterFrequency && month % planInterval(plan.gutterFrequency) === 0) out.push("gutter");
  if (plan.windowFrequency && month % planInterval(plan.windowFrequency) === 0) out.push("window");
  return out;
}

/** Days to try for a visit, nearest to the target first (the day after before the day before). Only working days. */
export function candidateDays(target: ISODate, today: ISODate, rules: BookingRules): ISODate[] {
  const anyDistance = { ...rules, horizonDays: 100_000 };
  const days: ISODate[] = [];
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    for (const d of i === 0 ? [target] : [addDays(target, i), addDays(target, -i)]) {
      if (checkDate(d, today, anyDistance).ok) days.push(d);
    }
  }
  return days;
}

export interface Reserved {
  /** Every visit still to come after the first, in order */
  visits: PlanVisit[];
  /** Target dates that couldn't be reserved. They're tried again daily. */
  missing: ISODate[];
}

/**
 * Reserves whatever is missing from the plan's next 12 months. Safe to run any number of times: a visit
 * is only ever made once, and one Jimmy cancelled stays cancelled.
 */
export async function reserveVisits(plan: PlanRecord, first: BookingRecord, today: ISODate, rules: BookingRules = bookingRules): Promise<Reserved> {
  const store = getBookingStore();
  const existing = await store.planVisits(plan.ref);
  const have = new Set(existing.map((v) => v.month));
  const from = plan.startDate > today ? plan.startDate : today;
  const until = addMonthsSameDay(from, planRules.reserveMonths);

  // Far enough to pass `until`, however long the plan has been running.
  let through = 0;
  while (addMonthsSameDay(plan.startDate, through + 1) <= until) through++;
  const due = visitMonths(plan, through).filter((m) => !have.has(m));

  const results = await Promise.all(
    due.map(async (month): Promise<PlanVisit | ISODate | null> => {
      const target = addMonthsSameDay(plan.startDate, month);
      // Long gone (the plan was paused, say): nothing to reserve.
      if (addDays(target, SEARCH_DAYS) <= today) return null;
      return (await reserveOne(plan, first, month, target, today, rules)) ?? target;
    }),
  );
  const made = results.filter((r): r is PlanVisit => r !== null && typeof r === "object");
  return {
    visits: [...existing, ...made].filter((v) => v.month > 0 && v.status === "confirmed" && v.date > today).sort((a, b) => (a.date < b.date ? -1 : 1)),
    missing: results.filter((r): r is ISODate => typeof r === "string"),
  };
}

async function reserveOne(
  plan: PlanRecord,
  first: BookingRecord,
  month: number,
  target: ISODate,
  today: ISODate,
  rules: BookingRules,
): Promise<PlanVisit | null> {
  const store = getBookingStore();
  const services = visitServices(plan, month);
  const gutter = services.includes("gutter");
  const window = services.includes("window") && first.window ? { ...first.window, priceDollars: plan.windowDollars ?? 0 } : null;
  const taken = groupTaken(await store.listTaken(addDays(target, -SEARCH_DAYS), addDays(target, SEARCH_DAYS)));

  for (const date of candidateDays(target, today, rules)) {
    const busy = taken.get(date) ?? [];
    if (busy.length >= rules.maxJobsPerDay) continue;
    for (const slot of rules.slots) {
      if (busy.includes(slot.id)) continue;
      const result = await store.create(
        {
          ref: makeRef("KGG"),
          date,
          slotId: slot.id,
          services,
          packageId: gutter ? first.packageId : null,
          rinse: gutter && first.rinse,
          window,
          screenNote: window ? first.screenNote : "",
          priceDollars: (gutter ? (plan.gutterDollars ?? 0) : 0) + (window?.priceDollars ?? 0),
          priceIsEstimate: gutter && first.priceIsEstimate,
          customer: first.customer,
          address: first.address,
          notes:
            `Reserved visit on recurring plan ${plan.ref}, ${month} months after the first (booking ${first.ref}, which has the customer's notes). ` +
            "The plan year is paid in one invoice after the year's first cleaning, so don't invoice this visit on its own.",
          idempotencyKey: `${plan.ref}-month-${month}`,
          attribution: null,
          planRef: plan.ref,
          planMonth: month,
        },
        rules.maxJobsPerDay,
      );
      if (result.ok) return { ref: result.booking.ref, month, date: result.booking.date, status: result.booking.status };
      if (result.reason === "plan_cancelled") return null;
      // Someone took it a moment ago. The next time, or the next day.
      if (result.reason !== "slot_taken") break;
    }
  }
  return null;
}
