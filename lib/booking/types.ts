import type { BookableService, ServiceId } from "@/content/catalog";
import type { PlanFrequencyId, WindowFrequencyId } from "@/content/plans";
import type { PackageId } from "@/content/pricing";
import type { WindowScopeId, WindowSizeId } from "@/content/windows";
import type { Attribution } from "@/lib/attribution/classify";

/** Calendar date in the business time zone, "YYYY-MM-DD". Never a JS Date, to dodge TZ drift. */
export type ISODate = string;
/** Start time id from bookingRules.slots, "HH:MM" */
export type SlotId = string;

export interface BookingRecord {
  id: string;
  /** Short reference shown to the customer, e.g. KGG-7F3K2 */
  ref: string;
  date: ISODate;
  slotId: SlotId;
  /** What's done on this visit: gutters, windows, or both */
  services: BookableService[];
  /** The house package, when gutters are booked; null for windows only */
  packageId: PackageId | null;
  rinse: boolean;
  /** The window cleaning, when windows are booked */
  window: WindowJob | null;
  /** The customer's note about screens they can't take down ("" for none) */
  screenNote: string;
  /** The whole visit, computed on the server from content/pricing.ts and content/windows.ts */
  priceDollars: number;
  /** True when the gutter part is a "from" price (a large house) */
  priceIsEstimate: boolean;
  customer: { name: string; email: string; phone: string };
  address: { street: string; city: string; zip: string };
  notes: string;
  /** Sent by the browser once per booking attempt, so a retry can't book twice */
  idempotencyKey?: string;
  /** Where the inquiry came from (lib/attribution). Internal only. */
  attribution?: Attribution | null;
  /** The recurring plan this visit belongs to, and how many months after its first visit (0 = the first) */
  planRef?: string | null;
  planMonth?: number | null;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

/** A recurring plan (db/migrations/006, the plans table). It starts with a booking and runs until cancelled. */
export interface NewPlan {
  /** KGP-XXXXX */
  ref: string;
  gutterFrequency: PlanFrequencyId | null;
  windowFrequency: WindowFrequencyId | null;
  /** Each visit's part at the plan price, in whole dollars. null when that service isn't on the plan. */
  gutterDollars: number | null;
  windowDollars: number | null;
  termsVersion: string;
}

export interface PlanRecord extends NewPlan {
  /** The booking it starts with, whose customer and house are the plan's */
  bookingRef: string;
  startDate: ISODate;
  status: "active" | "cancelled";
}

export interface PlanVisit {
  ref: string;
  month: number;
  date: ISODate;
  status: "confirmed" | "cancelled";
}

export type EmailStatus = "pending" | "sent" | "failed" | "fallback";

/** One email in the log (db/migrations/006, email_log). The key is what stops it going out twice. */
export interface NewEmail {
  key: string;
  audience: "owner" | "customer";
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface EmailRecord extends Omit<NewEmail, "html" | "text"> {
  /** null once it's sent: the log doesn't keep the contents */
  html: string | null;
  text: string | null;
  status: EmailStatus;
  attempts: number;
  lastAttemptAt: string | null;
  createdAt: string;
}

export interface EmailPatch {
  status: EmailStatus;
  attempts?: number;
  providerId?: string;
  error?: string | null;
}

/** The window part of a booking. Only priced jobs are booked; the rest are quote requests. */
export interface WindowJob {
  size: Exclude<WindowSizeId, "large">;
  scope: WindowScopeId;
  priceDollars: number;
}

/** "quote": window cleaning that needs a price first. "guards": gutter guard installation. */
export type LeadKind = "quote" | "guards";

/** A request that isn't a booked day (db/migrations/005, the leads table). */
export interface NewLead {
  /** KGR-XXXXX */
  ref: string;
  kind: LeadKind;
  /** Everything they asked about, e.g. ["guards", "window"] */
  services: ServiceId[];
  packageId: PackageId | null;
  rinse: boolean;
  window: { size: WindowSizeId; scope: WindowScopeId } | null;
  /** How often they'd like the windows cleaned; null for one time (or no windows) */
  windowFrequency: WindowFrequencyId | null;
  /** The part of the job with a published price (gutters), never a quote */
  knownPriceDollars: number | null;
  customer: { name: string; email: string; phone: string };
  address: { street: string; city: string; zip: string };
  notes: string;
  screenNote: string;
  /** Gutter guards: when the 24-hour reply is due (ISO) */
  respondBy: string | null;
  attribution: Attribution | null;
  idempotencyKey?: string;
}

export interface LeadRecord extends NewLead {
  id: string;
  /** The booking it was sent along with, or was booked as later */
  bookingRef: string | null;
  createdAt: string;
}

export type NewBooking = Omit<BookingRecord, "id" | "status" | "createdAt">;

export type CreateResult =
  /** `plan` and `lead`: the plan it started and the quote request sent with it, if any */
  | { ok: true; booking: BookingRecord; duplicate?: boolean; plan: PlanRecord | null; lead: LeadRecord | null }
  /**
   * referral_invalid / referral_used: the referral code doesn't exist, or another booking already used it.
   * plan_cancelled: a later visit of a plan that has been cancelled.
   */
  | { ok: false; reason: "slot_taken" | "day_full" | "referral_invalid" | "referral_used" | "plan_cancelled" };

export interface CreateOptions {
  referralCode?: string;
  /** Start a recurring plan with this booking, in the same step */
  plan?: NewPlan;
  /** File a quote request with this booking, in the same step */
  lead?: NewLead;
}

/** A referral from the /refer form (db/migrations/004_referrals.sql) */
export interface NewReferral {
  referrerName: string;
  referrerPhone: string;
  /** "" when they didn't give one */
  referrerEmail: string;
  reward: "cash" | "plan";
  friendName: string;
  friendPhone: string;
  friendEmail: string;
  friendTown: string;
  notes: string;
}

export interface ReferralRecord extends NewReferral {
  /** The friend's personal code: /referred/<code>. Works for one booking. */
  code: string;
  createdAt: string;
  /** The booking that used the code, once the friend books */
  bookingRef: string | null;
  bookedAt: string | null;
  /** Set by Jimmy once he's paid the thank-you */
  thankedAt: string | null;
}

export interface TakenSlot {
  date: ISODate;
  slotId: SlotId;
}

/**
 * Persistence boundary. The UI and API never touch storage directly, so swapping the
 * in-memory mock for Postgres/Supabase is a matter of choosing a different implementation.
 */
export interface BookingStore {
  /** Confirmed bookings between two dates, inclusive. Only what availability needs. */
  listTaken(from: ISODate, to: ISODate): Promise<TakenSlot[]>;
  /**
   * Create a booking or refuse it. MUST be atomic with respect to other creates: the
   * implementation itself guarantees one booking per (date, slot) and at most
   * `maxPerDay` per date, even under concurrent requests. With a referral code, it also
   * refuses a code that doesn't exist or was already used, and links the code to the new
   * booking in the same step, so one code can never pay for two bookings.
   */
  create(input: NewBooking, maxPerDay: number, opts?: CreateOptions): Promise<CreateResult>;
  /** The booking with this reference, or null. */
  findBooking(ref: string): Promise<BookingRecord | null>;
  /**
   * Put a confirmed booking on a plan: the plan, the booking's new price and its notes, all or nothing.
   * null if there's no such booking. A booking already on a plan comes back unchanged, `already: true`.
   */
  startPlan(
    bookingRef: string,
    plan: NewPlan,
    patch: { priceDollars: number; notes: string },
  ): Promise<{ booking: BookingRecord; plan: PlanRecord; already: boolean } | null>;
  /** Every plan that hasn't been cancelled. */
  activePlans(): Promise<PlanRecord[]>;
  /** A plan's visits so far, cancelled ones included. */
  planVisits(planRef: string): Promise<PlanVisit[]>;
  /** The referral a booking used, or null. */
  findReferralByBooking(ref: string): Promise<ReferralRecord | null>;
  /**
   * Save a referral with a new, unique code. If the same person already referred the same friend and
   * that code hasn't been used yet (they sent the form again), that referral is updated and returned
   * instead, so the friend never ends up with two codes.
   */
  createReferral(input: NewReferral): Promise<ReferralRecord>;
  /** The referral with this code, or null. */
  findReferral(code: string): Promise<ReferralRecord | null>;
  /**
   * Save a quote or gutter guard request. The same idempotency key twice returns the first one
   * (`duplicate: true`), so a double tap or a retry never files two requests.
   */
  createLead(input: NewLead): Promise<{ lead: LeadRecord; duplicate: boolean }>;
  /** The request with this reference, or null. */
  findLead(ref: string): Promise<LeadRecord | null>;
  /** Log an email before it's sent. The same key again changes nothing and returns the first one (`fresh: false`). */
  queueEmail(input: NewEmail): Promise<{ email: EmailRecord; fresh: boolean }>;
  updateEmail(key: string, patch: EmailPatch): Promise<void>;
  /** Emails logged since then that never went out. */
  unsentEmails(since: string): Promise<EmailRecord[]>;
  /** How many customer emails this address has been sent since then. */
  countCustomerEmails(to: string, since: string): Promise<number>;
}

export type SlotState = "open" | "taken" | "day_full" | "closed";

export interface SlotAvailability {
  id: SlotId;
  label: string;
  part: string;
  state: SlotState;
}

export type DayStatus = "open" | "full" | "closed" | "unavailable";

export interface DaySummary {
  date: ISODate;
  status: DayStatus;
  /** Bookable jobs left that day (min of cap headroom and open slots) */
  remaining: number;
  /** Why a day can't be booked, for the calendar's accessible label */
  reason?: "past" | "too_soon" | "closed" | "blackout" | "beyond_horizon" | "full";
}

export interface DayDetail extends DaySummary {
  slots: SlotAvailability[];
}
