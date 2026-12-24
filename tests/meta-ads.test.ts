import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let meta: typeof import("@/lib/meta-ads");

function browser() {
  const values = new Map<string, string>();
  const sessionValues = new Map<string, string>();
  const makeStorage = (map: Map<string, string>) => ({
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  });
  const fbq = vi.fn();
  const location = { hostname: "www.keystonegutterglow.com", pathname: "/gutter-cleaning", search: "?fbclid=test" };
  const navigator = { globalPrivacyControl: false };
  const page = { location, localStorage: makeStorage(values), sessionStorage: makeStorage(sessionValues), fbq };
  vi.stubGlobal("window", page);
  vi.stubGlobal("navigator", navigator);
  return { fbq, location, navigator, page, values, sessionValues };
}

beforeEach(async () => {
  vi.resetModules();
  meta = await import("@/lib/meta-ads");
});

afterEach(() => vi.unstubAllGlobals());

describe("Meta Pixel production and consent guards", () => {
  it("uses the designated business pixel, on production only", () => {
    expect(meta.META_PIXEL_ID).toBe("1871894947268162");
    expect(meta.metaPixelOn({ SITE_ENV: "production" })).toBe(true);
    expect(meta.metaPixelOn({ VERCEL_ENV: "production" })).toBe(true);
    expect(meta.metaPixelOn({ VERCEL_ENV: "preview" })).toBe(false);
    expect(meta.metaPixelOn({ NODE_ENV: "production" })).toBe(false);
  });

  it("limits visitor events to the custom domain and campaign routes", () => {
    expect(meta.metaPageAllowed("www.keystonegutterglow.com", "/booking", "?service=gutter&fbclid=x")).toBe(true);
    expect(meta.metaPageAllowed("keystonegutterglow.com", "/booking-confirmed")).toBe(true);
    expect(meta.metaPageAllowed("www.keystonegutterglow.com", "/booking-confirmed", "?ref=private")).toBe(false);
    expect(meta.metaPageAllowed("www.keystonegutterglow.com", "/check/booking/private")).toBe(false);
    expect(meta.metaPageAllowed("www.keystonegutterglow.com", "/referred/private")).toBe(false);
    expect(meta.metaPageAllowed("www.keystonegutterglow.com", "/gutter-cleaning", "?email=private")).toBe(false);
    expect(meta.metaPageAllowed("preview.vercel.app", "/gutter-cleaning")).toBe(false);
  });

  it("sends no events until allowed, and never on a disabled environment", () => {
    const { fbq } = browser();
    expect(meta.syncMetaPixel(true)).toBe(false);
    meta.setMetaConsent("allow");
    expect(meta.syncMetaPixel(false)).toBe(false);
    expect(fbq).not.toHaveBeenCalled();
  });

  it("disables automatic events and sends a single targeted PageView per route", () => {
    const { fbq, location } = browser();
    meta.setMetaConsent("allow");
    expect(meta.syncMetaPixel(true)).toBe(true);
    meta.syncMetaPixel(true);
    expect(fbq.mock.calls).toEqual([
      ["consent", "grant"],
      ["set", "autoConfig", false, meta.META_PIXEL_ID],
      ["init", meta.META_PIXEL_ID],
      ["trackSingle", meta.META_PIXEL_ID, "PageView"],
    ]);
    location.pathname = "/booking";
    location.search = "?service=gutter";
    meta.syncMetaPixel(true);
    expect(fbq.mock.calls.at(-1)).toEqual(["trackSingle", meta.META_PIXEL_ID, "PageView"]);
  });

  it("does not inject a script until consent, then injects only once", () => {
    const { page } = browser();
    // Simulate a browser without a pre-existing Meta Pixel.
    Object.assign(page, { fbq: undefined });
    const appendChild = vi.fn();
    vi.stubGlobal("document", { createElement: vi.fn(() => ({})), head: { appendChild } });
    meta.syncMetaPixel(true);
    expect(appendChild).not.toHaveBeenCalled();
    meta.setMetaConsent("allow");
    meta.syncMetaPixel(true);
    meta.syncMetaPixel(true);
    expect(appendChild).toHaveBeenCalledTimes(1);
    expect(appendChild.mock.calls[0]?.[0]).toMatchObject({ src: "https://connect.facebook.net/en_US/fbevents.js", async: true });
  });

  it("revokes tracking when consent is withdrawn or Global Privacy Control is on", () => {
    const { fbq, navigator } = browser();
    meta.setMetaConsent("allow");
    meta.syncMetaPixel(true);
    meta.setMetaConsent("deny");
    expect(meta.syncMetaPixel(true)).toBe(false);
    expect(fbq.mock.calls.at(-1)).toEqual(["consent", "revoke"]);
    navigator.globalPrivacyControl = true;
    expect(meta.setMetaConsent("allow")).toBe("deny");
    expect(meta.syncMetaPixel(true)).toBe(false);
  });

  it("revokes tracking on a sensitive page even after consent", () => {
    const { fbq, location } = browser();
    meta.setMetaConsent("allow");
    meta.syncMetaPixel(true);
    location.pathname = "/check/booking/private";
    expect(meta.syncMetaPixel(true)).toBe(false);
    expect(fbq.mock.calls.at(-1)).toEqual(["consent", "revoke"]);
  });
});

describe("Meta booking conversion", () => {
  it("reports a real confirmed appointment once, with no customer or booking fields", () => {
    const { fbq, location, sessionValues } = browser();
    meta.setMetaConsent("allow");
    meta.syncMetaPixel(true);
    expect(meta.reportMetaBooking("KGG-TEST", false)).toBe(false);
    location.pathname = "/booking-confirmed";
    location.search = "";
    meta.syncMetaPixel(true);
    expect(meta.reportMetaBooking("KGG-TEST", true)).toBe(false);
    expect(meta.reportMetaBooking("", false)).toBe(false);
    expect(meta.reportMetaBooking("KGG-TEST", false)).toBe(true);
    expect(meta.reportMetaBooking("KGG-TEST", false)).toBe(false);
    expect(sessionValues.get("kgg:meta-schedule:KGG-TEST")).toBe("1");
    const bookingCalls = fbq.mock.calls.filter((args) => args.includes("Schedule"));
    expect(bookingCalls).toEqual([["trackSingle", meta.META_PIXEL_ID, "Schedule"]]);
    expect(meta.reportMetaBooking("KGG-OTHER", false)).toBe(true);
  });

  it("doesn't mark a booking sent if the visitor declines", () => {
    const { fbq, location, sessionValues } = browser();
    location.pathname = "/booking-confirmed";
    location.search = "";
    meta.setMetaConsent("deny");
    meta.syncMetaPixel(true);
    expect(meta.reportMetaBooking("KGG-TEST", false)).toBe(false);
    expect(sessionValues.size).toBe(0);
    meta.setMetaConsent("allow");
    meta.syncMetaPixel(true);
    expect(meta.reportMetaBooking("KGG-TEST", false)).toBe(true);
    expect(fbq.mock.calls.at(-1)).toEqual(["trackSingle", meta.META_PIXEL_ID, "Schedule"]);
  });

  it("wires tracking to real saved confirmations, not a visit to the URL", () => {
    const confirmation = readFileSync("components/booking/BookingConfirmed.tsx", "utf8");
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(confirmation).toContain("if (!measure || !saved || saved.booking.demo) return;");
    expect(confirmation).toContain("reportMetaBooking(booking.ref, booking.demo)");
    expect(confirmation).toContain("window.addEventListener(META_PIXEL_READY, report)");
    expect(confirmation).toContain("reportBookingConversion(saved.booking.ref)");
    expect(layout).toContain("metaPixelOn() &&");
  });
});
