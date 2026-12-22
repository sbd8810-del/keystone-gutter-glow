import type { BookableService, ServiceId } from "@/content/catalog";
import type { PlanFrequencyId, WindowFrequencyId } from "@/content/plans";
import type { PackageId } from "@/content/pricing";
import type { WindowScopeId, WindowSizeId } from "@/content/windows";
import type { Attribution } from "@/lib/attribution/classify";
import { makeReferralCode, sameReferral } from "@/lib/referral/code";
import { supabaseHeaders } from "@/lib/supabase";
import type {
  BookingRecord,
  BookingStore,
  CreateOptions,
  CreateResult,
  EmailPatch,
  EmailRecord,
  EmailStatus,
  ISODate,
  LeadKind,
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
  WindowJob,
} from "../types";

/**
 * Supabase / Postgres store, talking to PostgREST over fetch (no client library needed).
 * Pair it with db/migrations/. The database does the real enforcing:
 *   - a partial unique index allows one confirmed booking per (service_date, slot_id)
 *   - a trigger takes a per-day advisory lock and refuses a booking over the daily cap
 *   - a unique idempotency key makes retries return the original booking
 * so double booking is impossible even if two servers race, or someone inserts by hand.
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-side only, never NEXT_PUBLIC). The key can
 * be the older service_role key or the newer sb_secret_ key: lib/supabase.ts sends either correctly.
 * The tests run this adapter against the real migrations on PGlite, through a small
 * PostgREST stand-in. Its SQL side has been checked on the live project (2026-11-05); its HTTPS calls first run on the launch deploy.
 */

const TIMEOUT_MS = 8000;

interface Row {
  id: string;
  ref: string;
  service_date: string;
  slot_id: string;
  /** Rows from before migration 005 have no services column in older test fixtures: gutters */
  services?: string[] | null;
  package_id: string | null;
  rinse: boolean;
  window_size?: string | null;
  window_scope?: string | null;
  window_price_dollars?: number | null;
  screen_note?: string | null;
  attribution?: Attribution | null;
  price_dollars: number;
  price_is_estimate: boolean;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  street: string;
  city: string;
  zip: string;
  notes: string;
  plan_ref?: string | null;
  plan_month?: number | null;
  status: "confirmed" | "cancelled";
  created_at: string;
}

function toRow(b: NewBooking) {
  return {
    ref: b.ref,
    service_date: b.date,
    slot_id: b.slotId,
    services: b.services,
    package_id: b.packageId ?? "",
    rinse: b.rinse,
    window_size: b.window?.size ?? "",
    window_scope: b.window?.scope ?? "",
    window_price_dollars: b.window?.priceDollars ?? null,
    screen_note: b.screenNote,
    attribution: b.attribution ?? null,
    channel: b.attribution?.channel ?? "",
    price_dollars: b.priceDollars,
    price_is_estimate: b.priceIsEstimate,
    customer_name: b.customer.name,
    customer_email: b.customer.email,
    customer_phone: b.customer.phone,
    street: b.address.street,
    city: b.address.city,
    zip: b.address.zip,
    notes: b.notes,
    idempotency_key: b.idempotencyKey ?? null,
    plan_ref: b.planRef ?? "",
    plan_month: b.planMonth ?? null,
  };
}

function fromRow(r: Row): BookingRecord {
  return {
    id: r.id,
    ref: r.ref,
    date: r.service_date,
    slotId: r.slot_id,
    services: (r.services?.length ? r.services : ["gutter"]) as BookableService[],
    packageId: (r.package_id || null) as PackageId | null,
    rinse: r.rinse,
    window:
      r.window_size && r.window_scope && r.window_price_dollars != null
        ? { size: r.window_size as WindowJob["size"], scope: r.window_scope as WindowScopeId, priceDollars: r.window_price_dollars }
        : null,
    screenNote: r.screen_note ?? "",
    attribution: r.attribution ?? null,
    priceDollars: r.price_dollars,
    priceIsEstimate: r.price_is_estimate,
    customer: { name: r.customer_name, email: r.customer_email, phone: r.customer_phone },
    address: { street: r.street, city: r.city, zip: r.zip },
    notes: r.notes,
    planRef: r.plan_ref ?? null,
    planMonth: r.plan_month ?? null,
    status: r.status,
    createdAt: r.created_at,
  };
}

interface PlanRow {
  ref: string;
  booking_ref: string;
  start_date: string;
  gutter_frequency: string | null;
  window_frequency: string | null;
  gutter_dollars: number | null;
  window_dollars: number | null;
  terms_version: string;
  status: "active" | "cancelled";
}

function toPlanRow(p: NewPlan) {
  return {
    ref: p.ref,
    gutter_frequency: p.gutterFrequency,
    window_frequency: p.windowFrequency,
    gutter_dollars: p.gutterDollars,
    window_dollars: p.windowDollars,
    terms_version: p.termsVersion,
  };
}

function fromPlanRow(r: PlanRow): PlanRecord {
  return {
    ref: r.ref,
    bookingRef: r.booking_ref,
    startDate: r.start_date,
    gutterFrequency: r.gutter_frequency as PlanFrequencyId | null,
    windowFrequency: r.window_frequency as WindowFrequencyId | null,
    gutterDollars: r.gutter_dollars,
    windowDollars: r.window_dollars,
    termsVersion: r.terms_version,
    status: r.status,
  };
}

interface EmailRow {
  key: string;
  created_at: string;
  audience: "owner" | "customer";
  to_address: string;
  subject: string;
  html: string | null;
  body_text: string | null;
  reply_to: string | null;
  status: EmailStatus;
  attempts: number;
  last_attempt_at: string | null;
}

function fromEmailRow(r: EmailRow): EmailRecord {
  return {
    key: r.key,
    audience: r.audience,
    to: r.to_address,
    subject: r.subject,
    html: r.html,
    text: r.body_text,
    replyTo: r.reply_to ?? undefined,
    status: r.status,
    attempts: r.attempts,
    lastAttemptAt: r.last_attempt_at,
    createdAt: r.created_at,
  };
}

interface ReferralRow {
  code: string;
  created_at: string;
  referrer_name: string;
  referrer_phone: string;
  referrer_email: string;
  reward: "cash" | "plan";
  friend_name: string;
  friend_phone: string;
  friend_email: string;
  friend_town: string;
  notes: string;
  booking_ref: string | null;
  booked_at: string | null;
  thanked_at: string | null;
}

function toReferralRow(r: NewReferral, code: string) {
  return {
    code,
    referrer_name: r.referrerName,
    referrer_phone: r.referrerPhone,
    referrer_email: r.referrerEmail,
    reward: r.reward,
    friend_name: r.friendName,
    friend_phone: r.friendPhone,
    friend_email: r.friendEmail,
    friend_town: r.friendTown,
    notes: r.notes,
  };
}

function fromReferralRow(r: ReferralRow): ReferralRecord {
  const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));
  return {
    code: r.code,
    createdAt: iso(r.created_at)!,
    referrerName: r.referrer_name,
    referrerPhone: r.referrer_phone,
    referrerEmail: r.referrer_email,
    reward: r.reward,
    friendName: r.friend_name,
    friendPhone: r.friend_phone,
    friendEmail: r.friend_email,
    friendTown: r.friend_town,
    notes: r.notes,
    bookingRef: r.booking_ref,
    bookedAt: iso(r.booked_at),
    thankedAt: iso(r.thanked_at),
  };
}

interface LeadRow {
  id: string;
  ref: string;
  created_at: string;
  kind: LeadKind;
  services: string[];
  package_id: string | null;
  rinse: boolean;
  window_size: string | null;
  window_scope: string | null;
  window_frequency?: string | null;
  booking_ref?: string | null;
  known_price_dollars: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  street: string;
  city: string;
  zip: string;
  notes: string;
  screen_note: string;
  respond_by: string | null;
  attribution: Attribution | null;
  idempotency_key: string | null;
}

function toLeadRow(l: NewLead) {
  return {
    ref: l.ref,
    kind: l.kind,
    services: l.services,
    package_id: l.packageId,
    rinse: l.rinse,
    window_size: l.window?.size ?? null,
    window_scope: l.window?.scope ?? null,
    window_frequency: l.windowFrequency,
    known_price_dollars: l.knownPriceDollars,
    customer_name: l.customer.name,
    customer_email: l.customer.email,
    customer_phone: l.customer.phone,
    street: l.address.street,
    city: l.address.city,
    zip: l.address.zip,
    notes: l.notes,
    screen_note: l.screenNote,
    respond_by: l.respondBy,
    attribution: l.attribution,
    channel: l.attribution?.channel ?? null,
    idempotency_key: l.idempotencyKey ?? null,
  };
}

function fromLeadRow(r: LeadRow): LeadRecord {
  const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));
  return {
    id: r.id,
    ref: r.ref,
    createdAt: iso(r.created_at)!,
    kind: r.kind,
    services: r.services as ServiceId[],
    packageId: (r.package_id || null) as PackageId | null,
    rinse: r.rinse,
    window: r.window_size && r.window_scope ? { size: r.window_size as WindowSizeId, scope: r.window_scope as WindowScopeId } : null,
    windowFrequency: (r.window_frequency ?? null) as WindowFrequencyId | null,
    bookingRef: r.booking_ref ?? null,
    knownPriceDollars: r.known_price_dollars,
    customer: { name: r.customer_name, email: r.customer_email, phone: r.customer_phone },
    address: { street: r.street, city: r.city, zip: r.zip },
    notes: r.notes,
    screenNote: r.screen_note,
    respondBy: iso(r.respond_by),
    attribution: r.attribution,
    idempotencyKey: r.idempotency_key ?? undefined,
  };
}

export class SupabaseBookingStore implements BookingStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
  ) {}

  private headers(): HeadersInit {
    return supabaseHeaders(this.serviceKey);
  }

  /** One PostgREST call. Every method that isn't more particular goes through here. */
  private async rest<T>(what: string, path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      method: init.method ?? "GET",
      headers: { ...this.headers(), ...(init.prefer ? { Prefer: init.prefer } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase ${what} failed (${res.status})`);
    return (res.status === 204 ? null : await res.json()) as T;
  }

  async listTaken(from: ISODate, to: ISODate): Promise<TakenSlot[]> {
    const q = new URLSearchParams({ select: "service_date,slot_id", status: "eq.confirmed" });
    q.append("service_date", `gte.${from}`);
    q.append("service_date", `lte.${to}`);
    const res = await fetch(`${this.url}/rest/v1/bookings?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase listTaken failed (${res.status})`);
    const rows = (await res.json()) as Array<Pick<Row, "service_date" | "slot_id">>;
    return rows.map((r) => ({ date: r.service_date, slotId: r.slot_id }));
  }

  // The database applies the lower of `maxPerDay` and booking_settings.max_jobs_per_day, and uses
  // up a referral code in the same transaction (db/migrations/004_referrals.sql).
  async create(input: NewBooking, maxPerDay: number, opts: CreateOptions = {}): Promise<CreateResult> {
    const res = await fetch(`${this.url}/rest/v1/rpc/create_booking`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        p: {
          ...toRow(input),
          max_jobs_per_day: maxPerDay,
          ...(opts.referralCode ? { referral_code: opts.referralCode } : {}),
          ...(opts.plan ? { plan: toPlanRow(opts.plan) } : {}),
          ...(opts.lead ? { lead: toLeadRow(opts.lead) } : {}),
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase create_booking failed (${res.status})`);
    const out = (await res.json()) as { ok: boolean; reason?: string; booking?: Row; duplicate?: boolean; plan?: PlanRow | null; lead?: LeadRow | null };
    if (out.ok && out.booking) {
      return {
        ok: true,
        booking: fromRow(out.booking),
        duplicate: out.duplicate,
        plan: out.plan ? fromPlanRow(out.plan) : null,
        lead: out.lead ? fromLeadRow(out.lead) : null,
      };
    }
    const reasons = ["day_full", "referral_invalid", "referral_used", "plan_cancelled"] as const;
    const reason = reasons.find((r) => r === out.reason) ?? "slot_taken";
    return { ok: false, reason };
  }

  async findBooking(ref: string): Promise<BookingRecord | null> {
    const q = new URLSearchParams({ select: "*", ref: `eq.${ref}` });
    const res = await fetch(`${this.url}/rest/v1/bookings?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase findBooking failed (${res.status})`);
    const rows = (await res.json()) as Row[];
    return rows[0] ? fromRow(rows[0]) : null;
  }

  async startPlan(bookingRef: string, plan: NewPlan, patch: { priceDollars: number; notes: string }) {
    const out = await this.rest<{ ok: boolean; duplicate?: boolean; booking?: Row; plan?: PlanRow | null }>("start_plan", "rpc/start_plan", {
      method: "POST",
      body: { p: { booking_ref: bookingRef, plan: toPlanRow(plan), price_dollars: patch.priceDollars, notes: patch.notes } },
    });
    if (!out.ok || !out.booking) return null;
    if (!out.plan) throw new Error("Supabase start_plan returned no plan");
    return { booking: fromRow(out.booking), plan: fromPlanRow(out.plan), already: !!out.duplicate };
  }

  async activePlans(): Promise<PlanRecord[]> {
    const rows = await this.rest<PlanRow[]>("activePlans", `plans?${new URLSearchParams({ select: "*", status: "eq.active" })}`);
    return rows.map(fromPlanRow);
  }

  async planVisits(planRef: string): Promise<PlanVisit[]> {
    const q = new URLSearchParams({ select: "ref,service_date,plan_month,status", plan_ref: `eq.${planRef}` });
    const rows = await this.rest<Row[]>("planVisits", `bookings?${q}`);
    return rows
      .map((r) => ({ ref: r.ref, month: r.plan_month ?? 0, date: r.service_date, status: r.status }))
      .sort((a, b) => a.month - b.month);
  }

  async queueEmail(e: NewEmail): Promise<{ email: EmailRecord; fresh: boolean }> {
    const rows = await this.rest<EmailRow[]>("queueEmail", `email_log?${new URLSearchParams({ on_conflict: "key" })}`, {
      method: "POST",
      prefer: "return=representation,resolution=ignore-duplicates",
      body: { key: e.key, audience: e.audience, to_address: e.to, subject: e.subject, html: e.html, body_text: e.text, reply_to: e.replyTo ?? null },
    });
    if (rows[0]) return { email: fromEmailRow(rows[0]), fresh: true };
    const found = await this.rest<EmailRow[]>("queueEmail lookup", `email_log?${new URLSearchParams({ select: "*", key: `eq.${e.key}` })}`);
    if (!found[0]) throw new Error("Supabase queueEmail: email not found after a conflict");
    return { email: fromEmailRow(found[0]), fresh: false };
  }

  async updateEmail(key: string, patch: EmailPatch): Promise<void> {
    const now = new Date().toISOString();
    const done = patch.status === "sent" || patch.status === "fallback";
    // Only an email that hasn't been delivered can change: a late "failed" never overwrites "sent".
    await this.rest("updateEmail", `email_log?${new URLSearchParams({ key: `eq.${key}`, status: "in.(pending,failed)" })}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: {
        status: patch.status,
        last_attempt_at: now,
        ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
        ...(patch.providerId ? { provider_id: patch.providerId } : {}),
        ...(patch.error !== undefined ? { last_error: patch.error } : {}),
        // Delivered: keep the record, not the customer's details inside it.
        ...(done ? { sent_at: now, html: null, body_text: null } : {}),
      },
    });
  }

  async unsentEmails(since: string): Promise<EmailRecord[]> {
    const q = new URLSearchParams({ select: "*", status: "in.(pending,failed)", created_at: `gte.${since}` });
    return (await this.rest<EmailRow[]>("unsentEmails", `email_log?${q}`)).map(fromEmailRow);
  }

  async countCustomerEmails(to: string, since: string): Promise<number> {
    const q = new URLSearchParams({ select: "key", audience: "eq.customer", to_address: `eq.${to}`, created_at: `gte.${since}` });
    return (await this.rest<unknown[]>("countCustomerEmails", `email_log?${q}`)).length;
  }

  async findReferralByBooking(ref: string): Promise<ReferralRecord | null> {
    const q = new URLSearchParams({ select: "*", booking_ref: `eq.${ref}` });
    const res = await fetch(`${this.url}/rest/v1/referrals?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase findReferralByBooking failed (${res.status})`);
    const rows = (await res.json()) as ReferralRow[];
    return rows[0] ? fromReferralRow(rows[0]) : null;
  }

  async createReferral(input: NewReferral): Promise<ReferralRecord> {
    // The same referral sent again (say, after the email to Jimmy failed) updates the unused one.
    const q = new URLSearchParams({ select: "*", referrer_phone: `eq.${input.referrerPhone}`, booking_ref: "is.null" });
    const found = await fetch(`${this.url}/rest/v1/referrals?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!found.ok) throw new Error(`Supabase createReferral lookup failed (${found.status})`);
    const again = ((await found.json()) as ReferralRow[]).map(fromReferralRow).find((r) => sameReferral(r, input));
    if (again) {
      const res = await fetch(`${this.url}/rest/v1/referrals?${new URLSearchParams({ code: `eq.${again.code}` })}`, {
        method: "PATCH",
        headers: { ...this.headers(), Prefer: "return=representation" },
        body: JSON.stringify((({ code: _c, ...row }) => row)(toReferralRow(input, again.code))),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Supabase createReferral update failed (${res.status})`);
      const rows = (await res.json()) as ReferralRow[];
      return fromReferralRow(rows[0]!);
    }
    // A code clash is about one in 650 billion, but try again rather than fail if it happens.
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(`${this.url}/rest/v1/referrals`, {
        method: "POST",
        headers: { ...this.headers(), Prefer: "return=representation" },
        body: JSON.stringify(toReferralRow(input, makeReferralCode())),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 409) continue;
      if (!res.ok) throw new Error(`Supabase createReferral failed (${res.status})`);
      const rows = (await res.json()) as ReferralRow[];
      return fromReferralRow(rows[0]!);
    }
    throw new Error("Supabase createReferral: no free code");
  }

  async findReferral(code: string): Promise<ReferralRecord | null> {
    const q = new URLSearchParams({ select: "*", code: `eq.${code}` });
    const res = await fetch(`${this.url}/rest/v1/referrals?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase findReferral failed (${res.status})`);
    const rows = (await res.json()) as ReferralRow[];
    return rows[0] ? fromReferralRow(rows[0]) : null;
  }

  async findLead(ref: string): Promise<LeadRecord | null> {
    const q = new URLSearchParams({ select: "*", ref: `eq.${ref}` });
    const res = await fetch(`${this.url}/rest/v1/leads?${q}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase findLead failed (${res.status})`);
    const rows = (await res.json()) as LeadRow[];
    return rows[0] ? fromLeadRow(rows[0]) : null;
  }

  async createLead(input: NewLead): Promise<{ lead: LeadRecord; duplicate: boolean }> {
    // The same idempotency key again (a double tap, a retry after a dropped connection) inserts
    // nothing, and the first request comes back instead.
    const q = new URLSearchParams({ on_conflict: "idempotency_key" });
    const res = await fetch(`${this.url}/rest/v1/leads?${q}`, {
      method: "POST",
      headers: { ...this.headers(), Prefer: "return=representation,resolution=ignore-duplicates" },
      body: JSON.stringify(toLeadRow(input)),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Supabase createLead failed (${res.status})`);
    const rows = (await res.json()) as LeadRow[];
    if (rows[0]) return { lead: fromLeadRow(rows[0]), duplicate: false };
    if (!input.idempotencyKey) throw new Error("Supabase createLead returned nothing");
    const found = await fetch(`${this.url}/rest/v1/leads?${new URLSearchParams({ select: "*", idempotency_key: `eq.${input.idempotencyKey}` })}`, {
      headers: this.headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!found.ok) throw new Error(`Supabase createLead lookup failed (${found.status})`);
    const again = ((await found.json()) as LeadRow[])[0];
    if (!again) throw new Error("Supabase createLead: request not found after a conflict");
    return { lead: fromLeadRow(again), duplicate: true };
  }
}
