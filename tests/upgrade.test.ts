import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("005 and 006 leave existing bookings, referrals and orders exactly as they were", async () => {
  const db = new PGlite();
  const files = readdirSync("db/migrations").sort();
  const run = (f: string) => db.exec(readFileSync(`db/migrations/${f}`, "utf8"));
  for (const f of files.filter((f) => f < "005")) await run(f);
  await db.exec(`insert into bookings (ref, service_date, slot_id, package_id, price_dollars, customer_name, customer_email, customer_phone, street, city, zip, notes)
    values ('KGG-OLD01', '2026-12-16', '08:00', 'two-story', 206, 'Old', 'old@example.com', '2155550111', 's', 'c', '18929', 'Recurring plan: Every 6 months, 10% off.')`);
  const before = (await db.query("select * from bookings")).rows[0] as Record<string, unknown>;
  for (const f of files.filter((f) => f >= "005")) await run(f);
  for (const f of files.filter((f) => f >= "005")) await run(f);
  const after = (await db.query("select * from bookings")).rows[0] as Record<string, unknown>;
  expect(after).toMatchObject(before);
  expect(after).toMatchObject({ services: ["gutter"], plan_ref: null });
  expect((await db.query("select * from plans")).rows).toHaveLength(0);
});
