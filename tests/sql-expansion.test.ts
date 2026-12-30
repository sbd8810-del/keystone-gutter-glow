import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTRIBUTION_SITE, organicChannels } from "@/content/attribution";
import { classify } from "@/lib/attribution/classify";
import { SupabaseBookingStore } from "@/lib/booking/store/supabase";
import type { NewBooking, NewLead } from "@/lib/booking/types";
import { freshDatabase, postgrestShim } from "./helpers";

// Migration 005 on PGlite: the window columns on bookings, the leads table, and the two internal
// views that count organic jobs. Nothing here touches a real database.

let db: PGlite;
// Cold PGlite startup and migrations can exceed the default 10s hook on a small runner.
beforeAll(async () => {
  db = await freshDatabase();
}, 30_000);
afterAll(async () => {
  await db.close();
});

let n = 0;
const ref = (prefix: "KGG" | "KGR") => `${prefix}-X${String(++n).padStart(4, "0")}`;

async function createBooking(over: Record<string, unknown> = {}) {
  const p = {
    ref: ref("KGG"),
    service_date: `2026-12-${String(10 + (n % 15)).padStart(2, "0")}`,
    slot_id: ["08:00", "10:00", "12:00", "14:00"][n % 4],
    package_id: "two-story",
    price_dollars: 229,
    customer_name: "SQL Test",
    customer_email: "sql@example.com",
    customer_phone: "2155550100",
    street: "1 Test Ln",
    city: "Jamison",
    zip: "18929",
    ...over,
  };
  const { rows } = await db.query<{ r: { ok: boolean; reason?: string; booking?: Record<string, unknown> } }>(
    "select public.create_booking($1::jsonb) as r",
    [JSON.stringify(p)],
  );
  return rows[0]!.r;
}

const lead = (over: Record<string, unknown> = {}) => {
  const row = {
    ref: ref("KGR"),
    kind: "guards",
    services: ["guards"],
    customer_name: "Lead Test",
    customer_email: "lead@example.com",
    customer_phone: "2155550111",
    street: "2 Test Ln",
    city: "Jamison",
    zip: "18929",
    ...over,
  };
  const cols = Object.keys(row);
  return db.query(
    `insert into public.leads (${cols.join(",")}) values (${cols.map((c, i) => (c === "attribution" ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(",")}) returning ref`,
    cols.map((c) => (c === "attribution" ? JSON.stringify((row as Record<string, unknown>)[c]) : (row as Record<string, unknown>)[c])),
  );
};

describe("running 005 on the live database", () => {
  // The deploy runs 005 first, while the old code is still live. Existing rows and the old
  // code's bookings must come through unchanged.
  it("keeps existing bookings and referrals, and the old code can still book", async () => {
    const old = new PGlite();
    const dir = join(process.cwd(), "db", "migrations");
    const files = readdirSync(dir).sort();
    const run = (f: string) => old.exec(readFileSync(join(dir, f), "utf8"));
    try {
      for (const f of files.filter((f) => f < "005")) await run(f);
      const book = async (refId: string, date: string) =>
        (
          await old.query<{ r: { ok: boolean; booking?: Record<string, unknown> } }>("select public.create_booking($1::jsonb) as r", [
            JSON.stringify({
              ref: refId,
              service_date: date,
              slot_id: "08:00",
              package_id: "one-story",
              price_dollars: 169,
              customer_name: "Before 005",
              customer_email: "before@example.com",
              customer_phone: "2155550123",
              street: "3 Test Ln",
              city: "Jamison",
              zip: "18929",
            }),
          ])
        ).rows[0]!.r;
      expect((await book("KGG-OLD01", "2026-12-28")).ok).toBe(true);

      for (const f of files.filter((f) => f.startsWith("005"))) await run(f);
      // Running it a second time is safe too.
      for (const f of files.filter((f) => f.startsWith("005"))) await run(f);

      const { rows } = await old.query<{ ref: string; services: string[]; package_id: string; price_dollars: number; screen_note: string }>(
        "select ref, services, package_id, price_dollars, screen_note from public.bookings",
      );
      expect(rows).toEqual([{ ref: "KGG-OLD01", services: ["gutter"], package_id: "one-story", price_dollars: 169, screen_note: "" }]);

      // The old code's payload has no services: still a gutter booking.
      const after = await book("KGG-OLD02", "2026-12-29");
      expect(after.ok).toBe(true);
      expect(after.booking!.services).toEqual(["gutter"]);
    } finally {
      await old.close();
    }
  });
});

describe("bookings with windows", () => {
  it("keeps every older booking a gutter booking", async () => {
    const r = await createBooking();
    expect(r.ok).toBe(true);
    expect(r.booking!.services).toEqual(["gutter"]);
  });

  it("takes a windows-only booking with its size, scope and price", async () => {
    const r = await createBooking({
      services: ["window"],
      package_id: null,
      window_size: "one-story",
      window_scope: "exterior",
      window_price_dollars: 175,
      price_dollars: 175,
      screen_note: "One screen is stuck",
    });
    expect(r.ok).toBe(true);
    expect(r.booking).toMatchObject({ services: ["window"], package_id: null, window_size: "one-story", window_price_dollars: 175 });
  });

  it("refuses rows that don't add up", async () => {
    // gutters without a house package
    await expect(createBooking({ services: ["gutter"], package_id: null })).rejects.toThrow(/bookings_services_check/);
    // windows without a price
    await expect(createBooking({ services: ["window"], package_id: null, window_size: "one-story", window_scope: "exterior" })).rejects.toThrow(
      /bookings_services_check/,
    );
    // a large home can only be a quote request, never a booking
    await expect(
      createBooking({ services: ["window"], package_id: null, window_size: "large", window_scope: "exterior", window_price_dollars: 300 }),
    ).rejects.toThrow(/bookings_window_check/);
    // gutter guards are never booked on a day
    await expect(createBooking({ services: ["guards"] })).rejects.toThrow(/bookings_services_check/);
  });
});

describe("leads table", () => {
  it("takes a gutter guard request and a window quote", async () => {
    await expect(lead()).resolves.toBeTruthy();
    await expect(lead({ kind: "quote", services: ["window"], window_size: "large", window_scope: "exterior" })).resolves.toBeTruthy();
  });

  it("refuses a quote without the windows, a guard request without guards, and a bad ref", async () => {
    await expect(lead({ kind: "quote", services: ["window"] })).rejects.toThrow();
    await expect(lead({ kind: "guards", services: ["window"] })).rejects.toThrow();
    await expect(lead({ ref: "KGG-ABCDE" })).rejects.toThrow();
    await expect(lead({ exclude_reason: "because" })).rejects.toThrow();
  });

  it("keeps row-level security on", async () => {
    const { rows } = await db.query<{ rowsecurity: boolean }>("select rowsecurity from pg_tables where tablename = 'leads'");
    expect(rows[0]!.rowsecurity).toBe(true);
  });
});

describe("organic job tracking", () => {
  const organic = { v: 1, site: ATTRIBUTION_SITE, channel: "organic_search", organic: true };
  const milestone = async () => {
    const { rows } = await db.query<{ service: string; met: boolean; customers: number }>(
      "select service, met, customers::int as customers from public.organic_milestone order by service",
    );
    return Object.fromEntries(rows.map((r) => [r.service, r.met]));
  };

  beforeAll(async () => {
    await db.exec("delete from public.leads; delete from public.bookings;");
  });

  it("uses the same organic channels as the app", async () => {
    const { rows } = await db.query<{ def: string }>("select pg_get_viewdef('public.organic_jobs'::regclass) as def");
    for (const ch of organicChannels) expect(rows[0]!.def).toContain(`'${ch}'`);
    expect(rows[0]!.def).not.toContain("'paid'");
    expect(rows[0]!.def).not.toContain("'direct'");
  });

  it("counts nothing before launch day is set", async () => {
    await createBooking({ attribution: organic, channel: "organic_search" });
    await db.exec("update public.bookings set completed_services = '{gutter}', paid_in_full_at = now()");
    expect(await milestone()).toEqual({ gutter: false, guards: false, window: false });
  });

  it("counts a completed, fully paid organic job for each service in it", async () => {
    await db.exec("update public.booking_settings set expansion_launched_at = now() - interval '1 day'");
    expect(await milestone()).toEqual({ gutter: true, guards: false, window: false });

    const both = await createBooking({
      services: ["gutter", "window"],
      window_size: "two-story",
      window_scope: "exterior",
      window_price_dollars: 250,
      price_dollars: 479,
      attribution: { ...organic, channel: "ai_assistant" },
      channel: "ai_assistant",
    });
    await db.query("update public.bookings set completed_services = '{gutter,window}', paid_in_full_at = now() where ref = $1", [
      both.booking!.ref,
    ]);
    expect(await milestone()).toEqual({ gutter: true, guards: false, window: true });

    await lead({ attribution: organic, channel: "organic_search", completed_services: ["guards", "gutter"], paid_in_full_at: new Date() });
    expect(await milestone()).toEqual({ gutter: true, guards: true, window: true });
  });

  it("leaves out paid, unknown, unpaid, unfinished, excluded, pre-launch and old-site inquiries", async () => {
    await db.exec("delete from public.leads; delete from public.bookings;");
    const done = { completed_services: ["guards"], paid_in_full_at: new Date() };
    await lead({ ...done, attribution: { ...organic, channel: "paid", organic: false }, channel: "paid" });
    await lead({ ...done, attribution: { ...organic, channel: "direct", organic: false }, channel: "direct" });
    await lead({ ...done, attribution: { ...organic, channel: "referral_program", organic: false }, channel: "referral_program" });
    await lead({ attribution: organic, channel: "organic_search", completed_services: ["guards"] }); // not paid in full
    await lead({ attribution: organic, channel: "organic_search", paid_in_full_at: new Date() }); // not completed
    await lead({ ...done, attribution: organic, channel: "organic_search", exclude_reason: "test" });
    await lead({ ...done, attribution: { ...organic, site: "before-expansion" }, channel: "organic_search" });
    await lead({ ...done, attribution: organic, channel: "organic_search", created_at: new Date(Date.now() - 3 * 86_400_000) });
    expect(await milestone()).toEqual({ gutter: false, guards: false, window: false });
  });
});

describe("Supabase adapter for leads and window bookings", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", postgrestShim(db));
  });

  const newLead = (over: Partial<NewLead> = {}): NewLead => ({
    ref: ref("KGR"),
    kind: "quote",
    services: ["window"],
    packageId: null,
    rinse: false,
    window: { size: "large", scope: "exterior" },
    windowFrequency: null,
    knownPriceDollars: null,
    customer: { name: "Pat", email: "pat@example.com", phone: "2155550100" },
    address: { street: "1 Test Ln", city: "Jamison", zip: "18929" },
    notes: "Three floors",
    screenNote: "",
    respondBy: null,
    attribution: classify({ v: 1, first: { at: new Date().toISOString(), landing: "/window-cleaning", ref: "www.google.com", utm: {}, clicks: [] }, last: { at: new Date().toISOString(), landing: "/window-cleaning", ref: "www.google.com", utm: {}, clicks: [] } }),
    ...over,
  });

  it("saves a request once per idempotency key and reads it back", async () => {
    const store = new SupabaseBookingStore("http://db.test", "service-key");
    const key = crypto.randomUUID();
    const a = await store.createLead(newLead({ idempotencyKey: key }));
    expect(a.duplicate).toBe(false);
    expect(a.lead.window).toEqual({ size: "large", scope: "exterior" });
    expect(a.lead.attribution).toMatchObject({ channel: "organic_search", organic: true });
    const b = await store.createLead(newLead({ idempotencyKey: key }));
    expect(b).toMatchObject({ duplicate: true, lead: { ref: a.lead.ref } });
    expect((await store.findLead(a.lead.ref))?.notes).toBe("Three floors");
    const { rows } = await db.query<{ channel: string }>("select channel from public.leads where ref = $1", [a.lead.ref]);
    expect(rows[0]!.channel).toBe("organic_search");
  });

  it("round-trips a gutters-and-windows booking", async () => {
    const store = new SupabaseBookingStore("http://db.test", "service-key");
    const booking: NewBooking = {
      ref: ref("KGG"),
      date: "2026-12-29",
      slotId: "08:00",
      services: ["gutter", "window"],
      packageId: "two-story",
      rinse: false,
      window: { size: "two-story", scope: "exterior", priceDollars: 250 },
      screenNote: "Garage screen won't come out",
      priceDollars: 479,
      priceIsEstimate: false,
      customer: { name: "Pat", email: "pat@example.com", phone: "2155550100" },
      address: { street: "1 Test Ln", city: "Jamison", zip: "18929" },
      notes: "",
    };
    const made = await store.create(booking, 4);
    expect(made.ok).toBe(true);
    if (made.ok) {
      expect(made.booking.services).toEqual(["gutter", "window"]);
      expect(made.booking.window).toEqual({ size: "two-story", scope: "exterior", priceDollars: 250 });
      expect(made.booking.screenNote).toBe("Garage screen won't come out");
      expect(made.booking.priceDollars).toBe(479);
    }
  });
});
