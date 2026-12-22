import { makeReferralCode, sameReferral } from "@/lib/referral/code";
import type {
  BookingRecord,
  BookingStore,
  CreateOptions,
  CreateResult,
  EmailPatch,
  EmailRecord,
  ISODate,
  LeadRecord,
  NewBooking,
  NewEmail,
  NewLead,
  NewPlan,
  NewReferral,
  PlanRecord,
  PlanVisit,
  ReferralRecord,
  TakenSlot,
} from "../types";

/**
 * DEMO AND DEVELOPMENT ONLY. lib/storage.ts refuses to select it on a production server unless
 * BOOKING_DEMO_MODE=true, and the booking UI labels every booking made through it as a demo.
 *
 * Creates run through a single queue, so the check ("is the slot free, is the day under the
 * cap?") and the insert happen as one step even when requests arrive at the same moment.
 * That mirrors what the Postgres version does with a unique index plus a per-day lock.
 *
 * Data lives in memory, so it resets on restart and isn't shared between server instances.
 */
export class MemoryBookingStore implements BookingStore {
  private rows: BookingRecord[];
  private referrals: ReferralRecord[] = [];
  private leads: LeadRecord[] = [];
  private plans: PlanRecord[] = [];
  private emails: EmailRecord[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  constructor(seed: BookingRecord[] = []) {
    this.rows = [...seed];
  }

  async listTaken(from: ISODate, to: ISODate): Promise<TakenSlot[]> {
    return this.rows
      .filter((r) => r.status === "confirmed" && r.date >= from && r.date <= to)
      .map((r) => ({ date: r.date, slotId: r.slotId }));
  }

  /** One change at a time, whatever else is waiting. */
  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private addPlan(booking: BookingRecord, plan: NewPlan): PlanRecord {
    const record: PlanRecord = { ...plan, bookingRef: booking.ref, startDate: booking.date, status: "active" };
    this.plans.push(record);
    booking.planRef = plan.ref;
    booking.planMonth = 0;
    return record;
  }

  create(input: NewBooking, maxPerDay: number, opts: CreateOptions = {}): Promise<CreateResult> {
    const attempt = async (): Promise<CreateResult> => {
      // A retried request (double tap, dropped connection) gets the booking it already made.
      if (input.idempotencyKey) {
        const earlier = this.rows.find((r) => r.idempotencyKey === input.idempotencyKey);
        if (earlier) {
          return {
            ok: true,
            booking: { ...earlier },
            duplicate: true,
            plan: this.plans.find((p) => p.bookingRef === earlier.ref) ?? null,
            lead: this.leads.find((l) => l.idempotencyKey === `${input.idempotencyKey}-quote`) ?? null,
          };
        }
      }
      // A later visit of a plan: only while the plan is active.
      if (input.planRef && this.plans.find((p) => p.ref === input.planRef)?.status !== "active") return { ok: false, reason: "plan_cancelled" };
      // A referral code has to exist and be unused, and is used up by this booking.
      const referral = opts.referralCode ? this.referrals.find((r) => r.code === opts.referralCode) : undefined;
      if (opts.referralCode && !referral) return { ok: false, reason: "referral_invalid" };
      if (referral?.bookingRef) return { ok: false, reason: "referral_used" };
      const sameDay = this.rows.filter((r) => r.status === "confirmed" && r.date === input.date);
      if (sameDay.some((r) => r.slotId === input.slotId)) return { ok: false, reason: "slot_taken" };
      if (sameDay.length >= maxPerDay) return { ok: false, reason: "day_full" };

      const booking: BookingRecord = {
        ...input,
        id: crypto.randomUUID(),
        status: "confirmed",
        createdAt: new Date().toISOString(),
      };
      this.rows.push(booking);
      if (referral) {
        referral.bookingRef = booking.ref;
        referral.bookedAt = booking.createdAt;
      }
      const plan = opts.plan ? { ...this.addPlan(booking, opts.plan) } : null;
      let lead: LeadRecord | null = null;
      if (opts.lead) {
        lead = {
          ...opts.lead,
          id: crypto.randomUUID(),
          createdAt: booking.createdAt,
          bookingRef: booking.ref,
          idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}-quote` : undefined,
        };
        this.leads.push(lead);
      }
      return { ok: true, booking: { ...booking }, plan, lead };
    };
    return this.exclusive(attempt);
  }

  async findBooking(ref: string): Promise<BookingRecord | null> {
    const b = this.rows.find((r) => r.ref === ref);
    return b ? { ...b } : null;
  }

  startPlan(bookingRef: string, plan: NewPlan, patch: { priceDollars: number; notes: string }) {
    return this.exclusive(async () => {
      const b = this.rows.find((r) => r.ref === bookingRef && r.status === "confirmed");
      if (!b) return null;
      const existing = this.plans.find((p) => p.ref === b.planRef);
      if (existing) return { booking: { ...b }, plan: { ...existing }, already: true };
      const record = this.addPlan(b, plan);
      Object.assign(b, patch);
      return { booking: { ...b }, plan: { ...record }, already: false };
    });
  }

  async activePlans(): Promise<PlanRecord[]> {
    return this.plans.filter((p) => p.status === "active").map((p) => ({ ...p }));
  }

  async planVisits(planRef: string): Promise<PlanVisit[]> {
    return this.rows
      .filter((r) => r.planRef === planRef)
      .map((r) => ({ ref: r.ref, month: r.planMonth ?? 0, date: r.date, status: r.status }))
      .sort((a, b) => a.month - b.month);
  }

  async queueEmail(e: NewEmail): Promise<{ email: EmailRecord; fresh: boolean }> {
    const earlier = this.emails.find((x) => x.key === e.key);
    if (earlier) return { email: { ...earlier }, fresh: false };
    const record: EmailRecord = { ...e, status: "pending", attempts: 0, lastAttemptAt: null, createdAt: new Date().toISOString() };
    this.emails.push(record);
    return { email: { ...record }, fresh: true };
  }

  async updateEmail(key: string, patch: EmailPatch): Promise<void> {
    const e = this.emails.find((x) => x.key === key);
    if (!e || e.status === "sent" || e.status === "fallback") return;
    e.status = patch.status;
    e.attempts = patch.attempts ?? e.attempts;
    e.lastAttemptAt = new Date().toISOString();
    if (patch.status === "sent" || patch.status === "fallback") e.html = e.text = null;
  }

  async unsentEmails(since: string): Promise<EmailRecord[]> {
    return this.emails.filter((e) => (e.status === "pending" || e.status === "failed") && e.createdAt >= since).map((e) => ({ ...e }));
  }

  async countCustomerEmails(to: string, since: string): Promise<number> {
    return this.emails.filter((e) => e.audience === "customer" && e.to === to && e.createdAt >= since).length;
  }

  async findReferralByBooking(ref: string): Promise<ReferralRecord | null> {
    const r = this.referrals.find((x) => x.bookingRef === ref);
    return r ? { ...r } : null;
  }

  async createReferral(input: NewReferral): Promise<ReferralRecord> {
    const again = this.referrals.find((r) => !r.bookingRef && sameReferral(r, input));
    if (again) {
      Object.assign(again, input);
      return { ...again };
    }
    let code = makeReferralCode();
    while (this.referrals.some((r) => r.code === code)) code = makeReferralCode();
    const record: ReferralRecord = { ...input, code, createdAt: new Date().toISOString(), bookingRef: null, bookedAt: null, thankedAt: null };
    this.referrals.push(record);
    return { ...record };
  }

  async findReferral(code: string): Promise<ReferralRecord | null> {
    const r = this.referrals.find((x) => x.code === code);
    return r ? { ...r } : null;
  }

  createLead(input: NewLead): Promise<{ lead: LeadRecord; duplicate: boolean }> {
    const run = async () => {
      const earlier = input.idempotencyKey ? this.leads.find((l) => l.idempotencyKey === input.idempotencyKey) : undefined;
      if (earlier) return { lead: { ...earlier }, duplicate: true };
      const lead: LeadRecord = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString(), bookingRef: null };
      this.leads.push(lead);
      return { lead: { ...lead }, duplicate: false };
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  async findLead(ref: string): Promise<LeadRecord | null> {
    const l = this.leads.find((x) => x.ref === ref);
    return l ? { ...l } : null;
  }

  /** Tests only: every request saved so far. */
  allLeads(): LeadRecord[] {
    return this.leads.map((l) => ({ ...l }));
  }
}
