import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as referralPost } from "@/app/api/referrals/route";
import { getBookingStore, resetBookingStore } from "@/lib/booking/store";
import { signCheck } from "@/lib/notify/check";
import { resetRateLimits } from "@/lib/rateLimit";
import { resolveStorage, serverKey } from "@/lib/storage";

// Regression tests for the two failures found on the live site on 2026-12-20 (lib/spam.ts):
// autofill filled the hidden "Company" box, and the server then threw the referral or booking away
// while the page said it worked (or said "Something went wrong" on every try).

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
beforeEach(() => {
  resetRateLimits();
  resetBookingStore();
});

describe("the anti-spam box", () => {
  it("is display:none, with nothing autofill recognizes", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Trap } = await import("@/components/forms/Trap");
    const html = renderToStaticMarkup(createElement(Trap, { value: "", onChange: () => {} }));
    expect(html).toMatch(/^<div hidden="" aria-hidden="true">/);
    expect(html).toMatch(/autocomplete="off"/i);
    expect(html).toContain('tabindex="-1"');
    expect(html).not.toMatch(/company|organi[sz]ation|business|name="(name|email|tel|phone|address)"/i);
  });

  it("is the only kind left on every form", () => {
    const forms = [
      "components/booking/BookingApp.tsx",
      "components/refer/ReferForm.tsx",
      "components/plan/PlanDialog.tsx",
      "components/guards/GuardForm.tsx",
      "components/firewood/OrderForm.tsx",
    ];
    for (const file of forms) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toMatch(/<Trap value=/);
      // The old box: a visible "Company" label moved off screen with a .hp class.
      expect(src, file).not.toMatch(/^\s*Company\s*$/m);
      expect(src, file).not.toMatch(/styles\.hp\b/);
    }
  });
});

describe("a filled box on the referral form", () => {
  const valid = {
    name: "Pat Example",
    phone: "(215) 555-0100",
    email: "pat@example.com",
    reward: "cash",
    friendName: "Sam Neighbor",
    friendPhone: "215-555-0111",
    friendEmail: "",
    friendTown: "",
    notes: "",
    consent: true,
  };
  const post = (body: unknown) =>
    referralPost(
      new Request("http://localhost/api/referrals", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.9" },
        body: JSON.stringify(body),
      }),
    );

  it("is refused out loud, with the phone number, and nothing is saved", async () => {
    const save = vi.spyOn(getBookingStore(), "createReferral");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await post({ ...valid, company: "Keystone Gutter Glow LLC" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).not.toHaveProperty("ok");
    expect(body.notice).toBeUndefined();
    expect(body.error).toMatch(/Call or text Jimmy at \(214\) 642-5081/);
    expect(save).not.toHaveBeenCalled();
    // The log says which form, and nothing about the person.
    expect(warn).toHaveBeenCalledWith("[referrals] refused: the hidden anti-spam box was filled");
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/Pat|Sam|555|example\.com/);
  });

  it("doesn't get in the way of the same referral without it", async () => {
    const res = await post({ ...valid, company: "" });
    expect(res.status).toBe(201);
    const body = await res.json();
    // The demo store in tests: saved, with the friend's code, and nothing sent.
    expect(body).toMatchObject({ ok: true, demo: true });
    expect(body.code).toMatch(/^[A-Z0-9]{8}$/);
  });
});

describe("the Supabase key", () => {
  it("prefers the newer secret key, which keeps working after the old JWT keys are retired", () => {
    const env = { BOOKING_STORE: "supabase", SUPABASE_URL: "https://x.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: "eyJold", SUPABASE_SECRET_KEY: "sb_secret_new" };
    expect(serverKey(env)).toBe("sb_secret_new");
    expect(resolveStorage(env)).toEqual({ kind: "supabase", url: "https://x.supabase.co", serviceKey: "sb_secret_new" });
  });

  it("falls back to SUPABASE_SERVICE_ROLE_KEY, of either kind", () => {
    expect(serverKey({ SUPABASE_SERVICE_ROLE_KEY: "eyJold" })).toBe("eyJold");
    expect(serverKey({ SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x " })).toBe("sb_secret_x");
    // Anything in SUPABASE_SECRET_KEY that isn't a secret key is ignored, not sent to Supabase.
    expect(serverKey({ SUPABASE_SECRET_KEY: "eyJnot-a-secret-key", SUPABASE_SERVICE_ROLE_KEY: "eyJold" })).toBe("eyJold");
    expect(resolveStorage({ BOOKING_STORE: "supabase", SUPABASE_URL: "https://x.supabase.co" }).kind).toBe("unavailable");
    expect(resolveStorage({ BOOKING_STORE: "supabase", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "sb_secret_y" }).kind).toBe("supabase");
  });

  it("doesn't change the signature on links in emails already sent", () => {
    const before = signCheck("booking", "KGG-7F3K2", { SUPABASE_SERVICE_ROLE_KEY: "eyJold" });
    const after = signCheck("booking", "KGG-7F3K2", { SUPABASE_SERVICE_ROLE_KEY: "eyJold", SUPABASE_SECRET_KEY: "sb_secret_new" });
    expect(after).toBe(before);
  });
});
