import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postBooking } from "@/app/api/bookings/route";
import { GET as keepalive } from "@/app/api/keepalive/route";
import { POST as postAck } from "@/app/api/notices/ack/route";
import { POST as postPlan } from "@/app/api/plan-requests/route";
import { POST as postReferral } from "@/app/api/referrals/route";
import { POST as postRequest } from "@/app/api/requests/route";
import { bookingRules } from "@/content/booking";
import { guardGuarantee } from "@/content/guards";
import { planRules } from "@/content/plans";
import { site } from "@/content/site";
import { windowPolicies } from "@/content/windows";
import { addDays, addMonthsSameDay, diffDays, formatLong, weekday } from "@/lib/booking/dates";
import { today } from "@/lib/booking/service";
import { resetBookingStore } from "@/lib/booking/store";
import { SupabaseBookingStore } from "@/lib/booking/store/supabase";
import { CUSTOMER_EMAILS_PER_DAY } from "@/lib/notify/outbox";
import { safeName } from "@/lib/notify/templates";
import { candidateDays, visitMonths, visitServices } from "@/lib/plan/visits";
import { resetRateLimits } from "@/lib/rateLimit";
import { firstBookable, freshDatabase, postgrestShim } from "./helpers";

// Every service combination, end to end on the server: the real route handlers, the real Supabase
// adapter and the real migrations (Postgres in memory), with a stand-in for Resend that records what
// would have been emailed. Nothing leaves this computer.

interface Sent {
  key: string | null;
  to: string;
  subject: string;
  html: string;
  text: string;
  reply_to?: string;
}

let db: PGlite;
let sent: Sent[] = [];
/** What the stand-in answers: 200, or a status to fail with */
let resend: (e: Sent) => number = () => 200;

beforeAll(async () => {
  db = await freshDatabase();
}, 60_000);

beforeEach(async () => {
  await db.exec("truncate bookings, plans, leads, referrals, email_log cascade");
  sent = [];
  resend = () => 200;
  resetBookingStore();
  resetRateLimits();
  vi.stubEnv("BOOKING_STORE", "supabase");
  vi.stubEnv("SUPABASE_URL", "http://db.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "Keystone Gutter Glow <bookings@keystonegutterglow.com>");
  vi.stubEnv("FORMSUBMIT_ENABLED", "true");
  const rest = postgrestShim(db);
  vi.stubGlobal("fetch", (async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input) !== "https://api.resend.com/emails") return rest(input, init);
    const body = JSON.parse(String(init!.body)) as Omit<Sent, "to" | "key"> & { to: string[] };
    const email: Sent = { ...body, to: body.to[0]!, key: new Headers(init!.headers).get("Idempotency-Key") };
    const status = resend(email);
    if (status === 200) sent.push(email);
    return new Response(JSON.stringify(status === 200 ? { id: `email_${sent.length}` } : { message: "no" }), { status });
  }) as typeof fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetBookingStore();
});

const contact = {
  name: "Casey Sample",
  email: "casey@example.com",
  phone: "2155550100",
  street: "1 Test Ln",
  city: "Jamison",
  zip: "18929",
  notes: "Gate code 1234",
};
const day = (skip = 5) => firstBookable(today(), bookingRules, skip);
const call = async (handler: (r: Request) => Promise<Response>, body: Record<string, unknown>) => {
  const res = await handler(new Request("http://test/api", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "203.0.113.5" } }));
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};
const book = (over: Record<string, unknown>) => call(postBooking, { ...contact, date: day(), idempotencyKey: crypto.randomUUID(), ...over });
const ask = (over: Record<string, unknown>) => call(postRequest, { ...contact, idempotencyKey: crypto.randomUUID(), ...over });
const customerMail = () => sent.filter((e) => e.to === contact.email);
const ownerMail = () => sent.filter((e) => e.to === site.email);
const rows = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows;

const gutter = { packageId: "two-story" }; // $229
const windows = { windowSize: "two-story", windowScope: "exterior" }; // $247

describe("all seven service combinations", () => {
  it("1. gutters: booked and confirmed", async () => {
    const { status, body } = await book({ services: ["gutter"], ...gutter });
    expect(status).toBe(201);
    expect(body).toMatchObject({ owner: "sent", notice: null, customerEmail: "sent" });
    expect(body.booking).toMatchObject({ services: ["gutter"], priceDollars: 229, quote: null, visits: [], planRef: null });
    expect(customerMail()[0]!.subject).toBe(`Booked for ${formatLong(day())}: gutter cleaning (${body.booking.ref})`);
  });

  it("2. windows: booked and confirmed, with what the customer has to do", async () => {
    const { body } = await book({ services: ["window"], ...windows });
    expect(body.booking).toMatchObject({ services: ["window"], packageId: null, priceDollars: 247, quote: null });
    expect(customerMail()[0]!.text).toContain(windowPolicies.screens);
    expect(customerMail()[0]!.text).toContain("Window frequency: One-time cleaning");
  });

  it("3. guards: a quote request, never an appointment", async () => {
    const { status, body } = await ask({ kind: "guards", services: ["guards"] });
    expect(status).toBe(201);
    expect(body).toMatchObject({ owner: "sent", customerEmail: "sent" });
    expect(await rows("select * from bookings")).toHaveLength(0);
    const mail = customerMail()[0]!;
    expect(mail.subject).toBe(`We have your quote request (${body.request.ref})`);
    expect(mail.text).toContain("This is not a booking");
    expect(mail.text).toContain(guardGuarantee.text);
    expect(`${mail.subject} ${mail.text}`).not.toMatch(/you're booked|booked for|your appointment/i);
    expect(ownerMail()[0]!.subject).toContain("Gutter guard quote request");
  });

  it("4. gutters + windows: one visit, one total", async () => {
    const { body } = await book({ services: ["gutter", "window"], ...gutter, rinse: true, ...windows });
    expect(body.booking).toMatchObject({ services: ["gutter", "window"], priceDollars: 229 + 25 + 247, quote: null });
    expect(await rows("select * from bookings")).toHaveLength(1);
    expect(customerMail()[0]!.text).toContain("This visit: $501");
  });

  it("5. gutters + guards: the gutters booked, the guards a linked quote, in one email each", async () => {
    const { body } = await book({ services: ["gutter"], quoteServices: ["guards"], ...gutter });
    expect(body.booking.priceDollars).toBe(229);
    expect(body.booking.quote).toMatchObject({ services: ["guards"], window: null });
    const [lead] = await rows("select * from leads");
    expect(lead).toMatchObject({ kind: "guards", services: ["guards"], booking_ref: body.booking.ref, ref: body.booking.quote.ref, known_price_dollars: null });
    expect(Math.round((Date.parse(body.booking.quote.respondBy) - Date.now()) / 3_600_000)).toBe(24);
    expect(customerMail()).toHaveLength(1);
    expect(customerMail()[0]!.text).toContain("WAITING FOR A QUOTE DATE, NOT BOOKED");
    expect(customerMail()[0]!.text).toContain("Jimmy will get back to you to set up a date to come out, measure your gutters and give you a quote");
    expect(ownerMail()).toHaveLength(1);
    expect(ownerMail()[0]!.subject).toContain(`quote request ${body.booking.quote.ref}`);
    expect(ownerMail()[0]!.text).toContain("ALSO NEEDS A QUOTE");
  });

  it("6. windows + guards: the windows booked, the guards quoted; or both quoted for a large home", async () => {
    const { body } = await book({ services: ["window"], quoteServices: ["guards"], ...windows });
    expect(body.booking).toMatchObject({ services: ["window"], priceDollars: 247, quote: { services: ["guards"] } });

    const large = await ask({ kind: "guards", services: ["window", "guards"], windowSize: "large", windowScope: "interior", windowPlanId: "3-months" });
    expect(large.status).toBe(201);
    const [lead] = await rows("select * from leads where booking_ref is null");
    expect(lead).toMatchObject({ kind: "guards", services: ["guards", "window"], window_size: "large", window_scope: "interior", window_frequency: "3-months" });
    expect(customerMail().at(-1)!.text).toContain("Quarterly cleaning (every three months)");
    expect(customerMail().at(-1)!.text).toContain(windowPolicies.interiorHome);
  });

  it("7. all three: gutters and windows booked, guards quoted", async () => {
    const { body } = await book({ services: ["gutter", "window"], quoteServices: ["guards"], ...gutter, ...windows });
    expect(body.booking).toMatchObject({ services: ["gutter", "window"], priceDollars: 476, quote: { services: ["guards"] } });
  });

  it("7b. all three on a large home: only the gutters are booked, the windows and guards are quoted together", async () => {
    const { body } = await book({ services: ["gutter"], quoteServices: ["window", "guards"], ...gutter, windowSize: "large", windowScope: "exterior", screenNote: "Two are stuck" });
    expect(body.booking).toMatchObject({ services: ["gutter"], priceDollars: 229, window: null });
    expect(body.booking.quote).toMatchObject({ services: ["window", "guards"], window: { size: "large", scope: "exterior" } });
    const [lead] = await rows("select * from leads");
    expect(lead).toMatchObject({ kind: "guards", screen_note: "Two are stuck" });
  });

  it("answers guards with a date to measure and quote, and windows on their own with a price", async () => {
    await ask({ kind: "guards", services: ["guards"] });
    const guards = customerMail()[0]!.text;
    expect(guards).toContain("Jimmy will get back to you to set up a date to come out, measure your gutters and give you a quote,");
    expect(guards).not.toContain("with a price");
    expect(ownerMail()[0]!.text).toContain("set up a date to measure the gutters and give the quote");

    await ask({ kind: "guards", services: ["window", "guards"], windowSize: "large", windowScope: "exterior" });
    const both = customerMail().at(-1)!.text;
    expect(both).toContain("give you a quote for the guards and the windows");
    expect(both).not.toContain("with a price");

    await ask({ kind: "quote", services: ["window"], windowSize: "large", windowScope: "exterior" });
    const windowsOnly = customerMail().at(-1)!.text;
    expect(windowsOnly).toContain("Jimmy will get back to you with a price");
    expect(windowsOnly).not.toMatch(/set up a date|measure/);
    expect(ownerMail().at(-1)!.text).not.toMatch(/set up a date|measure/);

    const { body } = await book({ services: ["gutter"], quoteServices: ["window"], ...gutter, windowSize: "large", windowScope: "exterior" });
    expect(body.booking.quote).toMatchObject({ services: ["window"] });
    expect(customerMail().at(-1)!.text).toContain("WAITING FOR A PRICE, NOT BOOKED");
    expect(customerMail().at(-1)!.text).not.toMatch(/set up a date|measure/);
  });

  it("won't quote windows that have a price, or book windows that don't", async () => {
    expect((await book({ services: ["gutter"], quoteServices: ["window"], ...gutter, ...windows })).status).toBe(400);
    expect((await book({ services: ["window"], windowSize: "large", windowScope: "exterior" })).status).toBe(400);
    expect((await book({ services: [], quoteServices: ["guards"] })).status).toBe(400);
    expect(await rows("select * from bookings")).toHaveLength(0);
    expect(await rows("select * from leads")).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it("saves neither the booking nor the quote when the day is full", async () => {
    const date = day();
    for (let i = 0; i < bookingRules.maxJobsPerDay; i++) await book({ services: ["gutter"], ...gutter, date, email: `n${i}@example.com` });
    const { status } = await book({ services: ["gutter"], quoteServices: ["guards"], ...gutter, date, planFrequencyId: "3-months", planTerms: true });
    expect(status).toBe(409);
    expect(await rows("select * from leads")).toHaveLength(0);
    expect(await rows("select * from plans")).toHaveLength(0);
  });
});

describe("quarterly plans", () => {
  it("prices quarterly windows 10% off, the year up front, and needs the terms ticked", async () => {
    const q = { services: ["window"], ...windows, windowPlanId: "3-months" };
    const refused = await book(q);
    expect(refused.status).toBe(400);
    expect(refused.body.errors.planTerms).toBeTruthy();
    const { body } = await book({ ...q, planTerms: true });
    expect(body.booking).toMatchObject({ priceDollars: 222, windowPlanId: "3-months", planFrequencyId: null });
    const [plan] = await rows("select * from plans");
    expect(plan).toMatchObject({ window_dollars: 222, gutter_dollars: null, terms_version: planRules.termsVersion, status: "active" });
    expect(customerMail()[0]!.text).toContain("Windows: 4 cleanings at $222 = $888");
    expect(customerMail()[0]!.text).toContain("Invoice after this visit: $888");
    const one = await book({ services: ["window"], windowSize: "one-story", windowScope: "exterior", windowPlanId: "3-months", planTerms: true, email: "b@example.com" });
    expect(one.body.booking.priceDollars).toBe(158);
  });

  it("reserves a year of visits on open working days, near the same date, as real bookings", async () => {
    const date = day();
    const { body } = await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true, date });
    const visits = await rows<{ d: string; plan_month: number; price_dollars: number; services: string[]; customer_email: string }>(
      "select service_date::text as d, plan_month, price_dollars, services, customer_email from bookings where plan_month > 0 order by plan_month",
    );
    expect(visits.map((v) => v.plan_month)).toEqual([3, 6, 9, 12]);
    expect(body.booking.visits).toEqual(visits.map((v) => v.d));
    for (const v of visits) {
      expect(weekday(v.d)).not.toBe(0);
      expect(Math.abs(diffDays(v.d, addMonthsSameDay(date, v.plan_month)))).toBeLessThanOrEqual(1);
      expect(v).toMatchObject({ price_dollars: 222, services: ["window"], customer_email: contact.email });
    }
    // One confirmation for the lot, not one per visit
    expect(customerMail()).toHaveLength(1);
    for (const v of visits) expect(customerMail()[0]!.text).toContain(formatLong(v.d));
  });

  it("puts quarterly gutters and windows on the same visits, and splits different schedules", async () => {
    const both = await book({ services: ["gutter", "window"], ...gutter, ...windows, planFrequencyId: "3-months", windowPlanId: "3-months", planTerms: true });
    expect(both.body.booking).toMatchObject({ priceDollars: 206 + 222 });
    const visits = await rows("select services, price_dollars from bookings where plan_month > 0");
    expect(visits).toHaveLength(4);
    for (const v of visits) expect(v).toEqual({ services: ["gutter", "window"], price_dollars: 428 });
    expect(customerMail()[0]!.text).toContain(`Invoice after this visit: $${4 * 428}`);

    const mix = { gutterFrequency: "6-months", windowFrequency: "3-months" } as const;
    expect(visitMonths(mix, 12)).toEqual([3, 6, 9, 12]);
    expect(visitServices(mix, 3)).toEqual(["window"]);
    expect(visitServices(mix, 6)).toEqual(["gutter", "window"]);
    expect(visitMonths({ gutterFrequency: "4-months", windowFrequency: "3-months" }, 12)).toEqual([3, 4, 6, 8, 9, 12]);
  });

  it("keeps a one-time service off the later visits, and charges it once", async () => {
    await book({ services: ["gutter", "window"], ...gutter, ...windows, windowPlanId: "3-months", planTerms: true });
    const visits = await rows("select services, package_id from bookings where plan_month > 0");
    for (const v of visits) expect(v).toEqual({ services: ["window"], package_id: null });
    expect(customerMail()[0]!.text).toContain("Invoice after this visit: $1117 (the plan year, plus $229 one-time)");
  });

  it("goes to the next open day when a day is full, and never past the daily limit", async () => {
    const date = day();
    const target = candidateDays(addMonthsSameDay(date, 3), today(), bookingRules)[0]!;
    const store = new SupabaseBookingStore("http://db.test", "service-key");
    for (const slot of bookingRules.slots.slice(0, bookingRules.maxJobsPerDay)) {
      await db.query(
        `insert into bookings (ref, service_date, slot_id, package_id, price_dollars, customer_name, customer_email, customer_phone, street, city, zip)
         values ($1, $2, $3, 'one-story', 169, 'x', 'x@example.com', '2155550111', 's', 'c', '18929')`,
        [`KGG-X${slot.id.slice(0, 2)}`, target, slot.id],
      );
    }
    const { body } = await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true, date });
    expect(body.booking.visits[0]).not.toBe(target);
    expect(await store.listTaken(target, target)).toHaveLength(bookingRules.maxJobsPerDay);
  });

  it("twelve customers starting plans for the same day never overbook any later day", async () => {
    const date = day();
    for (let i = 0; i < 12; i++) {
      await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true, date: addDays(date, 0), email: `p${i}@example.com` });
      if (i % 4 === 3) resetRateLimits();
    }
    const busiest = await rows<{ n: number }>("select count(*)::int as n from bookings where status = 'confirmed' group by service_date order by n desc limit 1");
    expect(busiest[0]!.n).toBeLessThanOrEqual(bookingRules.maxJobsPerDay);
  });

  it("frees every later visit when Jimmy cancels the plan, and the daily job doesn't bring them back", async () => {
    await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true });
    await db.exec("update plans set status = 'cancelled'");
    expect(await rows("select plan_month, status from bookings order by plan_month")).toEqual([
      { plan_month: 0, status: "confirmed" },
      ...[3, 6, 9, 12].map((plan_month) => ({ plan_month, status: "cancelled" })),
    ]);
    await keepalive(new Request("http://test/api/keepalive"));
    expect(await rows("select 1 from bookings where status = 'confirmed'")).toHaveLength(1);
  });

  it("cancels the plan with its first visit, but a single later visit on its own", async () => {
    await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true });
    await db.exec("update bookings set status = 'cancelled' where plan_month = 3");
    await keepalive(new Request("http://test/api/keepalive"));
    expect(await rows("select plan_month from bookings where status = 'confirmed' order by plan_month")).toEqual([0, 6, 9, 12].map((plan_month) => ({ plan_month })));
    await db.exec("update bookings set status = 'cancelled' where plan_month = 0");
    expect(await rows("select status from plans")).toEqual([{ status: "cancelled" }]);
    expect(await rows("select 1 from bookings where status = 'confirmed'")).toHaveLength(0);
  });

  it("keeps a year reserved as time goes by, until it's cancelled", async () => {
    await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true });
    // As if the plan had started 7 months ago
    await db.exec("update plans set start_date = (start_date - interval '7 months')::date");
    await keepalive(new Request("http://test/api/keepalive"));
    const months = (await rows<{ m: number }>("select plan_month as m from bookings where plan_month > 0 order by plan_month")).map((r) => r.m);
    expect(months).toEqual([3, 6, 9, 12, 15, 18]);
    await keepalive(new Request("http://test/api/keepalive"));
    expect(await rows("select 1 from bookings")).toHaveLength(7);
  });

  it("a retried booking has one plan, one set of visits and one email each", async () => {
    const body = { services: ["window"], quoteServices: ["guards"], ...windows, windowPlanId: "3-months", planTerms: true, idempotencyKey: crypto.randomUUID() };
    const [a, b] = await Promise.all([book(body), book(body)]);
    const c = await book(body);
    expect(new Set([a, b, c].map((r) => r!.body.booking.ref)).size).toBe(1);
    expect(c.body.booking.visits).toEqual(a.body.booking.visits);
    expect(c.body.booking.quote).toEqual(a.body.booking.quote);
    expect(await rows("select 1 from plans")).toHaveLength(1);
    expect(await rows("select 1 from leads")).toHaveLength(1);
    expect(await rows("select 1 from bookings")).toHaveLength(5);
    expect(sent).toHaveLength(2);
    expect(c.body).toMatchObject({ owner: "sent", customerEmail: "sent" });
  });

  it("'Make it recurring' starts a real plan too, with an email saying so", async () => {
    const { body } = await book({ services: ["gutter"], ...gutter });
    const add = { ...contact, frequencyId: "3-months", planTerms: true, bookingRef: body.booking.ref };
    const res = await call(postPlan, add);
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({ priceDollars: 206 });
    expect(res.body.booking.visits).toHaveLength(4);
    expect((await call(postPlan, add)).body.booking.visits).toEqual(res.body.booking.visits);
    expect(await rows("select 1 from plans")).toHaveLength(1);
    expect(customerMail().map((e) => e.subject.replace(/KG.-\w+/, ""))).toEqual([expect.stringMatching(/^Booked for/), "Your recurring plan is set up ()"]);
    expect(ownerMail()).toHaveLength(2);
  });
});

describe("emails", () => {
  it("has everything the confirmation should have, escaped, in HTML and text", async () => {
    const { body } = await book({ services: ["gutter", "window"], ...gutter, ...windows, name: "<b>Casey</b> Sample" });
    const m = customerMail()[0]!;
    for (const part of [body.booking.ref, formatLong(day()), "1 Test Ln, Jamison, PA 18929", "Two-story", "Exterior only", "$476", site.phone.display, site.email, "Gutter frequency", "Window frequency", "Arrival time"]) {
      expect(m.text).toContain(part);
      expect(m.html).toContain(part);
    }
    expect(m.html).not.toContain("<b>");
    expect(m.reply_to).toBe(site.email);
    expect(ownerMail()[0]!.reply_to).toBe(contact.email);
    expect(ownerMail()[0]!.text).toContain("Gate code 1234");
    expect(safeName("visit evil.com/x now")).not.toMatch(/evil\.com/);
  });

  it("falls back to FormSubmit for Jimmy when Resend refuses, and the daily job doesn't repeat it once he has it", async () => {
    resend = (e) => (e.to === site.email ? 403 : 200);
    const { body } = await book({ services: ["gutter"], ...gutter });
    expect(body).toMatchObject({ owner: "browser", customerEmail: "sent" });
    expect(body.notice.endpoint).toContain("formsubmit.co");
    expect((await call(postAck, { ...body.notice.ack, sig: "wrong" })).status).toBe(204);
    expect(await rows("select status from email_log where audience = 'owner'")).toEqual([{ status: "failed" }]);
    await call(postAck, body.notice.ack);
    expect(await rows("select status, html from email_log where audience = 'owner'")).toEqual([{ status: "fallback", html: null }]);
    resend = () => 200;
    await db.exec("update email_log set last_attempt_at = now() - interval '2 hours'");
    await keepalive(new Request("http://test/api/keepalive"));
    expect(ownerMail()).toHaveLength(0);
  });

  it("keeps the booking when emails fail, says so, and sends them the next day", async () => {
    vi.stubEnv("FORMSUBMIT_ENABLED", "");
    resend = () => 422;
    const { status, body } = await book({ services: ["gutter"], ...gutter });
    expect(status).toBe(201);
    expect(body).toMatchObject({ owner: "failed", notice: null, customerEmail: "failed" });
    resend = () => 200;
    await keepalive(new Request("http://test/api/keepalive"));
    expect(sent).toHaveLength(0); // too soon
    await db.exec("update email_log set last_attempt_at = now() - interval '2 hours'");
    await keepalive(new Request("http://test/api/keepalive"));
    expect(sent.map((e) => e.to).sort()).toEqual([contact.email, site.email].sort());
    await db.exec("update email_log set last_attempt_at = now() - interval '2 hours'");
    await keepalive(new Request("http://test/api/keepalive"));
    expect(sent).toHaveLength(2);
    expect(await rows("select distinct status, html, body_text from email_log")).toEqual([{ status: "sent", html: null, body_text: null }]);
  });

  it("doesn't confirm a booking that was cancelled before the retry", async () => {
    resend = () => 422;
    await book({ services: ["gutter"], ...gutter });
    await db.exec("update bookings set status = 'cancelled'; update email_log set last_attempt_at = now() - interval '2 hours'");
    resend = () => 200;
    await keepalive(new Request("http://test/api/keepalive"));
    expect(customerMail()).toHaveLength(0);
  });

  it("tries once more after a blip, with the same key", async () => {
    let first = true;
    resend = (e) => (e.to === contact.email && first ? ((first = false), 500) : 200);
    const { body } = await book({ services: ["gutter"], ...gutter });
    expect(body.customerEmail).toBe("sent");
    expect(customerMail()).toHaveLength(1);
  });

  it("stops the forms being used to flood someone's inbox", async () => {
    for (let i = 0; i < CUSTOMER_EMAILS_PER_DAY + 2; i++) await ask({ kind: "guards", services: ["guards"] });
    expect(customerMail()).toHaveLength(CUSTOMER_EMAILS_PER_DAY);
    expect(ownerMail()).toHaveLength(CUSTOMER_EMAILS_PER_DAY + 2);
  });

  it("without EMAIL_FROM, Jimmy still gets his and the page doesn't claim the customer did", async () => {
    vi.stubEnv("EMAIL_FROM", "");
    const { body } = await book({ services: ["gutter"], ...gutter });
    expect(body).toMatchObject({ owner: "sent", customerEmail: "off" });
    expect(customerMail()).toHaveLength(0);
  });

  it("without Resend, works as before: the browser sends Jimmy's email", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const { body } = await book({ services: ["gutter"], quoteServices: ["guards"], ...gutter });
    expect(body).toMatchObject({ owner: "browser", customerEmail: "off" });
    expect(body.notice.ack).toBeUndefined();
    expect(body.notice.fields["ALSO NEEDS A QUOTE"]).toContain("Gutter guard installation");
    expect(sent).toHaveLength(0);
  });

  it("never sends from a preview copy", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const { body } = await book({ services: ["gutter"], ...gutter });
    expect(body).toMatchObject({ owner: "off", customerEmail: "off", notice: null });
    expect(sent).toHaveLength(0);
  });

  it("emails Jimmy a referral once, and again only when it changes", async () => {
    const r = { name: "Robin Referrer", phone: "2155550120", email: "robin@example.com", reward: "cash", friendName: "Frankie Friend", friendPhone: "2155550121", friendEmail: "", friendTown: "Warwick", notes: "", consent: true };
    const a = await call(postReferral, r);
    expect(a).toMatchObject({ status: 201, body: { ok: true, owner: "sent" } });
    await call(postReferral, r);
    expect(ownerMail()).toHaveLength(1);
    expect(ownerMail()[0]!.subject).toContain("Frankie Friend");
    expect(ownerMail()[0]!.text).toMatch(/\/referred\/[A-Z0-9]+/);
    await call(postReferral, { ...r, notes: "Call after 5" });
    expect(ownerMail()).toHaveLength(2);
  });
});

describe("the new tables", () => {
  it("can be created twice without losing anything", async () => {
    await book({ services: ["window"], ...windows, windowPlanId: "3-months", planTerms: true });
    const { readFileSync } = await import("node:fs");
    await db.exec(readFileSync("db/migrations/006_plans_and_emails.sql", "utf8"));
    expect(await rows("select 1 from plans")).toHaveLength(1);
    expect(await rows("select 1 from bookings")).toHaveLength(5);
  });
});
