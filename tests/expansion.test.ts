import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postBooking } from "@/app/api/bookings/route";
import { POST as postRequest } from "@/app/api/requests/route";
import { bookingRules } from "@/content/booking";
import { guardGuarantee } from "@/content/guards";
import { getPackage, rinse } from "@/content/pricing";
import { interior, windowPrice, windowSizes } from "@/content/windows";
import { classify, maskPath, parseAttribution, touchFrom, type Touch } from "@/lib/attribution/classify";
import { today } from "@/lib/booking/service";
import { getBookingStore, resetBookingStore } from "@/lib/booking/store";
import type { MemoryBookingStore } from "@/lib/booking/store/memory";
import { OUTSIDE_AREA_ERROR, QUOTE_NOT_NEEDED_ERROR, SERVICES_ERROR, WINDOW_QUOTE_ERROR } from "@/lib/booking/validate";
import { resetRateLimits } from "@/lib/rateLimit";
import { firstBookable } from "./helpers";

// The 2026-12 expansion: window cleaning bookings, quote and gutter guard requests, and where
// inquiries come from. Real route handlers against the in-memory store; nothing leaves the machine.

const contact = {
  name: "Expansion Test",
  email: "expansion-test@example.com",
  phone: "2155550100",
  street: "1 Test Ln",
  city: "Jamison",
  zip: "18929",
  notes: "",
};

const post = (handler: (r: Request) => Promise<Response>, url: string, body: Record<string, unknown>, ip = "203.0.113.9") =>
  handler(
    new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );

const book = (over: Record<string, unknown>) =>
  post(postBooking, "http://localhost/api/bookings", { ...contact, date: firstBookable(today(), bookingRules), ...over });
const request = (over: Record<string, unknown>) => post(postRequest, "http://localhost/api/requests", { ...contact, ...over });

const errorsOf = async (res: Response) => Object.values(((await res.json()) as { errors: Record<string, string> }).errors);
const leads = () => (getBookingStore() as MemoryBookingStore).allLeads();

beforeEach(() => {
  vi.stubEnv("BOOKING_DEMO_SEED", "off");
  resetBookingStore();
  resetRateLimits();
});

describe("window prices", () => {
  it("are the brief's: $175 and $250 exterior, large homes a quote", () => {
    expect(windowPrice("one-story", "exterior")).toBe(175);
    expect(windowPrice("two-story", "exterior")).toBe(250);
    expect(windowPrice("large", "exterior")).toBeNull();
    expect(windowSizes.find((s) => s.id === "large")!.price).toBeNull();
  });

  it("has no interior price until Jimmy confirms one", () => {
    expect(interior.confirmed).toBe(false);
    expect(interior.prices).toBeNull();
    for (const s of windowSizes) expect(windowPrice(s.id, "interior")).toBeNull();
  });
});

describe("booking window cleaning", () => {
  const twoStory = getPackage("two-story")!.price;

  it("books exterior windows on their own at the published price, with the screen note", async () => {
    const res = await book({ services: ["window"], windowSize: "one-story", windowScope: "exterior", screenNote: "Back bedroom screen is painted in", priceDollars: 1 });
    expect(res.status).toBe(201);
    const { booking } = await res.json();
    expect(booking.services).toEqual(["window"]);
    expect(booking.priceDollars).toBe(175);
    expect(booking.window).toEqual({ size: "one-story", scope: "exterior", priceDollars: 175 });
    expect(booking.screenNote).toBe("Back bedroom screen is painted in");
  });

  it("prices gutters and windows on one visit as the sum, rinse included", async () => {
    const both = await book({ services: ["gutter", "window"], packageId: "two-story", windowSize: "two-story", windowScope: "exterior" });
    expect((await both.json()).booking.priceDollars).toBe(twoStory + 250);
    const withRinse = await book({ services: ["gutter", "window"], packageId: "two-story", rinse: true, windowSize: "two-story", windowScope: "exterior" });
    expect((await withRinse.json()).booking.priceDollars).toBe(twoStory + rinse.price + 250);
  });

  it("still books gutters for an older page that sends no services", async () => {
    const res = await book({ packageId: "one-story" });
    expect(res.status).toBe(201);
    expect((await res.json()).booking.services).toEqual(["gutter"]);
  });

  it("never books a job that needs a quote: interior windows or a large home", async () => {
    for (const over of [
      { windowSize: "one-story", windowScope: "interior" },
      { windowSize: "large", windowScope: "exterior" },
      { windowSize: "large", windowScope: "interior" },
    ]) {
      const res = await book({ services: ["window"], ...over });
      expect(res.status).toBe(400);
      expect(await errorsOf(res)).toContain(WINDOW_QUOTE_ERROR);
    }
    const both = await book({ services: ["gutter", "window"], packageId: "one-story", windowSize: "large", windowScope: "exterior" });
    expect(both.status).toBe(400);
  });

  it("asks for the size and scope, and refuses an empty or unbookable service list", async () => {
    const missing = await book({ services: ["window"] });
    expect(missing.status).toBe(400);
    const { errors } = await missing.json();
    expect(Object.keys(errors).sort()).toEqual(["windowScope", "windowSize"]);
    for (const services of [[], ["guards"]]) {
      const res = await book({ services, packageId: "one-story" });
      expect(res.status).toBe(400);
      expect(await errorsOf(res)).toContain(SERVICES_ERROR);
    }
  });

  it("ignores a gutter plan on a windows-only booking", async () => {
    const res = await book({ services: ["window"], windowSize: "two-story", windowScope: "exterior", planFrequencyId: "6-months", planTerms: true });
    expect(res.status).toBe(201);
    const { booking } = await res.json();
    expect(booking.priceDollars).toBe(250);
    expect(booking.planFrequencyId).toBeNull();
  });

  it("gives a retry of a window booking the same booking, not a second one", async () => {
    const key = crypto.randomUUID();
    const body = { services: ["window"], windowSize: "one-story", windowScope: "exterior", idempotencyKey: key };
    const a = await (await book(body)).json();
    const b = await (await book(body)).json();
    expect(b.booking.ref).toBe(a.booking.ref);
  });

  it("counts a combined visit as one of the day's places (current rule; open question for Jimmy)", async () => {
    const date = firstBookable(today(), bookingRules);
    const both = { services: ["gutter", "window"], packageId: "one-story", windowSize: "one-story", windowScope: "exterior", date };
    const results = await Promise.all(Array.from({ length: bookingRules.maxJobsPerDay + 2 }, () => book(both)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(bookingRules.maxJobsPerDay);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
  });
});

describe("POST /api/requests", () => {
  it("saves a gutter guard request with the guarantee clock, and never a price or a day", async () => {
    const now = Date.now();
    const res = await request({ kind: "guards", services: ["window"], notes: "Two-story colonial" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.request.ref).toMatch(/^KGR-/);
    expect(body.request.kind).toBe("guards");
    expect(body.request.services).toEqual(["guards", "window"]);
    const due = Date.parse(body.request.respondBy) - now;
    expect(due).toBeGreaterThan(guardGuarantee.hours * 3_600_000 - 60_000);
    expect(due).toBeLessThan(guardGuarantee.hours * 3_600_000 + 60_000);
    expect(body.notice).toBeNull(); // notifications are production-only
    const [lead] = leads();
    expect(lead!.knownPriceDollars).toBeNull();
    expect(JSON.stringify(lead)).not.toMatch(/"date"/);
  });

  it("saves window quotes only for jobs without a price", async () => {
    const interiorQuote = await request({ kind: "quote", services: ["window"], windowSize: "two-story", windowScope: "interior", screenNote: "One screen is stuck" });
    expect(interiorQuote.status).toBe(201);
    const large = await request({ kind: "quote", services: ["gutter", "window"], packageId: "two-story", windowSize: "large", windowScope: "exterior" });
    expect(large.status).toBe(201);
    expect(leads().map((l) => l.window)).toEqual([
      { size: "two-story", scope: "interior" },
      { size: "large", scope: "exterior" },
    ]);
    // The gutter part of a combined quote keeps its published price.
    expect(leads()[1]!.knownPriceDollars).toBe(getPackage("two-story")!.price);

    const priced = await request({ kind: "quote", services: ["window"], windowSize: "one-story", windowScope: "exterior" });
    expect(priced.status).toBe(400);
    expect(await errorsOf(priced)).toContain(QUOTE_NOT_NEEDED_ERROR);
  });

  it("checks the address like a booking does", async () => {
    const far = await request({ kind: "guards", zip: "15213" }); // Pittsburgh
    expect(far.status).toBe(400);
    expect(await errorsOf(far)).toContain(OUTSIDE_AREA_ERROR);
    const nj = await request({ kind: "guards", zip: "08540" });
    expect(nj.status).toBe(400);
    expect((await errorsOf(nj)).join(" ")).toMatch(/Pennsylvania/);
    const missing = await request({ kind: "guards", name: "", phone: "12", email: "nope" });
    expect(Object.keys((await missing.json()).errors).sort()).toEqual(["email", "name", "phone"]);
  });

  it("refuses unknown kinds and bad JSON, and swallows a bot", async () => {
    expect((await request({ kind: "firewood" })).status).toBe(400);
    const bad = await postRequest(new Request("http://localhost/api/requests", { method: "POST", body: "{nope" }));
    expect(bad.status).toBe(400);
    const bot = await request({ kind: "guards", company: "Spam LLC" });
    expect(bot.status).toBe(400);
    expect((await bot.json()).error).toMatch(/Call or text Jimmy/);
    expect(leads()).toHaveLength(0);
  });

  it("gives a retry the request it already saved", async () => {
    const key = crypto.randomUUID();
    const a = await (await request({ kind: "guards", idempotencyKey: key })).json();
    const b = await (await request({ kind: "guards", idempotencyKey: key })).json();
    expect(b.request.ref).toBe(a.request.ref);
    expect(leads()).toHaveLength(1);
  });

  it("stores where the request came from, checked on the server", async () => {
    const at = new Date().toISOString();
    const touch = { at, landing: "/gutter-guards", ref: "www.google.com", utm: {}, clicks: [] };
    await request({ kind: "guards", attribution: { v: 1, first: touch, last: touch } });
    expect(leads()[0]!.attribution).toMatchObject({ channel: "organic_search", organic: true, site: "2026-12-expansion" });
  });
});

describe("where inquiries come from", () => {
  const t = (over: Partial<Touch>): Touch => ({ at: "2026-12-20T15:00:00.000Z", landing: "/", ref: "", utm: {}, clicks: [], ...over });
  const one = (touch: Touch, opts?: { referralCode?: boolean }) => classify({ v: 1, first: touch, last: touch }, opts);

  it("counts search engines, AI assistants, social and other websites as organic", () => {
    expect(one(t({ ref: "www.google.com" }))).toMatchObject({ channel: "organic_search", organic: true });
    expect(one(t({ ref: "www.bing.com" })).channel).toBe("organic_search");
    expect(one(t({ ref: "chatgpt.com" }))).toMatchObject({ channel: "ai_assistant", organic: true });
    expect(one(t({ ref: "www.facebook.com" }))).toMatchObject({ channel: "organic_social", organic: true });
    expect(one(t({ ref: "www.nextdoor.com" })).organic).toBe(true);
    expect(one(t({ ref: "someblog.example" }))).toMatchObject({ channel: "web_referral", organic: true });
  });

  it("never calls unknown traffic organic", () => {
    expect(classify(null)).toMatchObject({ channel: "none", organic: false });
    expect(one(t({}))).toMatchObject({ channel: "direct", organic: false });
    expect(one(t({ utm: { source: "flyer", medium: "qr" } }))).toMatchObject({ channel: "campaign_other", organic: false });
  });

  it("calls anything that touched an ad paid, first visit or latest", () => {
    expect(one(t({ clicks: ["gclid"] }))).toMatchObject({ channel: "paid", organic: false });
    expect(one(t({ utm: { source: "google", medium: "cpc" } })).channel).toBe("paid");
    const organicThenAd = classify({ v: 1, first: t({ ref: "www.google.com" }), last: t({ clicks: ["gbraid"] }) });
    expect(organicThenAd).toMatchObject({ channel: "paid", organic: false });
  });

  it("keeps referral-program inquiries out of organic", () => {
    expect(one(t({ ref: "www.google.com" }), { referralCode: true })).toMatchObject({ channel: "referral_program", organic: false });
    expect(one(t({ landing: "/referred/[code]" })).channel).toBe("referral_program");
  });

  it("uses the latest visit when the first had no source", () => {
    expect(classify({ v: 1, first: t({}), last: t({ ref: "duckduckgo.com" }) }).channel).toBe("organic_search");
  });

  it("records host names, tag values and click id names, never full addresses or personal codes", () => {
    const touch = touchFrom(
      "https://www.keystonegutterglow.com/referred/ABC123?utm_source=newsletter&utm_medium=email&gclid=SECRETVALUE",
      "https://www.google.com/search?q=gutter+cleaning+jamison",
      "2026-12-20T15:00:00.000Z",
    );
    expect(touch).toEqual({
      at: "2026-12-20T15:00:00.000Z",
      landing: "/referred/[code]",
      ref: "www.google.com",
      utm: { source: "newsletter", medium: "email" },
      clicks: ["gclid"],
    });
    expect(JSON.stringify(touch)).not.toContain("SECRETVALUE");
    expect(maskPath("/check/booking/abc?s=1")).toBe("/check/[link]");
    // Moving between our own pages isn't a new arrival.
    expect(touchFrom("https://www.keystonegutterglow.com/booking", "https://keystonegutterglow.com/").ref).toBe("");
  });

  it("drops anything malformed the browser sends rather than guessing", () => {
    expect(parseAttribution(null)).toBeNull();
    expect(parseAttribution({ first: { at: "not a date" } })).toBeNull();
    const parsed = parseAttribution({ first: { at: "2026-12-20T15:00:00Z", landing: "javascript:alert(1)", ref: "<script>", utm: { source: 5 }, clicks: ["gclid", "evil"] } });
    expect(parsed!.first).toEqual({ at: "2026-12-20T15:00:00.000Z", landing: "/", ref: "", utm: {}, clicks: ["gclid"] });
  });
});
