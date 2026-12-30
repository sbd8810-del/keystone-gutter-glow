import { directoryPath, townGuides } from "@/content/townGuides";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { indexingAllowed } from "@/lib/deploy";

// Indexing, the sitemap and the JSON-LD all read the deployment's environment when they load,
// so each test sets the environment and then imports a fresh copy.

const ENV_KEYS = ["SITE_URL", "VERCEL_PROJECT_PRODUCTION_URL", "ALLOW_INDEXING", "FIREWOOD_PREVIEW", "SITE_MODE", "VERCEL_ENV", "SITE_ENV"];
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

async function load(env: Record<string, string | undefined>, firewood: "on" | "off" = "on") {
  vi.resetModules();
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  // Firewood is switched off on the site for now. Most of these test it switched on.
  (await import("@/content/season")).firewoodSwitch.off = firewood === "off";
  return {
    env: await import("@/lib/env"),
    headers: () => import("@/next.config").then((m) => m.default.headers!()),
    redirects: () => import("@/next.config").then((m) => m.default.redirects!()),
    sitemap: (await import("@/app/sitemap")).default,
    robots: (await import("@/app/robots")).default,
    schema: await import("@/lib/schema"),
    llms: (await import("@/lib/llms")).llmsText,
  };
}

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("Google indexing", () => {
  it("lists the live site, on Vercel or any other host, and never a preview, test copy or local run", () => {
    expect(indexingAllowed({ VERCEL_ENV: "production" })).toBe(true);
    expect(indexingAllowed({ SITE_ENV: "production" })).toBe(true);
    expect(indexingAllowed({ VERCEL_ENV: "preview" })).toBe(false);
    expect(indexingAllowed({ SITE_ENV: "preview", VERCEL_ENV: "production" })).toBe(false);
    expect(indexingAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(indexingAllowed({})).toBe(false);
  });

  it("can still be switched either way with ALLOW_INDEXING", () => {
    expect(indexingAllowed({ VERCEL_ENV: "production", ALLOW_INDEXING: "false" })).toBe(false);
    expect(indexingAllowed({ VERCEL_ENV: "preview", ALLOW_INDEXING: "true" })).toBe(true);
  });

  it("advertises the canonical sitemap on the live site and never blocks crawling", async () => {
    const { robots } = await load({ SITE_URL: "https://example.test/", VERCEL_ENV: "production" });
    expect(robots()).toEqual({ rules: { userAgent: "*", allow: "/" }, sitemap: "https://example.test/sitemap.xml" });
    expect(existsSync("public/robots.txt")).toBe(false);
  });

  it("does not advertise a sitemap on preview or explicitly non-indexable deployments", async () => {
    for (const env of [{ VERCEL_ENV: "preview" }, { VERCEL_ENV: "production", ALLOW_INDEXING: "false" }]) {
      const { robots } = await load(env);
      expect(robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
    }
  });

  it("tells Google to list the live site's pages, and sends no noindex header there except on the APIs", async () => {
    const { env, headers } = await load({ VERCEL_ENV: "production" });
    expect(env.allowIndexing).toBe(true);
    const rules = await headers();
    const robotsHeader = (source: string) => rules.find((r) => r.source === source)?.headers.find((h) => h.key === "X-Robots-Tag")?.value;
    expect(robotsHeader("/:path*")).toBeUndefined();
    expect(robotsHeader("/api/:path*")).toBe("noindex, nofollow");
  });

  it("keeps a preview out of Google entirely", async () => {
    const { env, headers } = await load({ VERCEL_ENV: "preview" });
    expect(env.allowIndexing).toBe(false);
    const all = (await headers()).find((r) => r.source === "/:path*")!;
    expect(all.headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" });
  });

  it("keeps private pages out of search results with page-level noindex", () => {
    for (const page of ["booking-confirmed", "check/[kind]/[id]", "firewood/order", "notify-test", "referred", "referred/[code]"]) {
      expect(readFileSync(`app/${page}/page.tsx`, "utf8"), page).toContain("robots: { index: false, follow: false }");
    }
  });
});

describe("legacy URLs", () => {
  it("redirects obsolete public URLs from Search Console to relevant live content", async () => {
    const { redirects } = await load({ VERCEL_ENV: "production" }, "off");
    expect(await redirects()).toEqual(expect.arrayContaining([
      { source: "/cancellation-policy", destination: "/terms#cancelling", permanent: true },
      { source: "/cookie-policy", destination: "/privacy#advertising-and-cookies", permanent: true },
      { source: "/contact", destination: "/#jimmy", permanent: true },
      { source: "/pricing", destination: "/#prices", permanent: true },
    ]));
    // Retired infrastructure is intentionally not redirected to an unrelated page.
    expect((await redirects()).some((r) => r.source === "/cdn-cgi/l/email-protection")).toBe(false);
    expect(readFileSync("content/legal.tsx", "utf8")).toContain('id: "cancelling"');
    expect(readFileSync("content/legal.tsx", "utf8")).toContain('id: "advertising-and-cookies"');
    expect(readFileSync("components/owner/Owner.tsx", "utf8")).toContain('id="jimmy"');
    expect(readFileSync("components/pricing/Pricing.tsx", "utf8")).toContain('id="prices"');
  });

  it("routes old contact and pricing links to the gutter site in firewood mode", async () => {
    const { redirects } = await load({ SITE_MODE: "firewood" }, "on");
    expect(await redirects()).toEqual(expect.arrayContaining([
      { source: "/contact", destination: "/gutters#jimmy", permanent: true },
      { source: "/pricing", destination: "/gutters#prices", permanent: true },
    ]));
  });
});

describe("sitemap", () => {
  // The service pages and the booking page come after the home page (and firewood, when it's listed).
  const services = (base: string) => [
    "/gutter-cleaning", "/window-cleaning", "/gutter-guards", "/booking", "/referrals",
    directoryPath, ...townGuides.map((g) => g.path),
  ].map((p) => `${base}${p}`);

  it("uses the configured address and lists firewood when it's public", async () => {
    const { sitemap } = await load({ SITE_URL: "https://example.test/", FIREWOOD_PREVIEW: "true" });
    expect(sitemap().map((p) => p.url)).toEqual(["https://example.test/", "https://example.test/firewood", ...services("https://example.test")]);
  });

  it("falls back to Vercel's production domain, and leaves firewood out when it's hidden", async () => {
    const { sitemap } = await load({ VERCEL_PROJECT_PRODUCTION_URL: "keystone-gutter-glow.vercel.app", VERCEL_ENV: "production" });
    const base = "https://keystone-gutter-glow.vercel.app";
    expect(sitemap().map((p) => p.url)).toEqual([`${base}/`, ...services(base)]);
  });

  it("lists /gutters instead in firewood mode", async () => {
    const { sitemap } = await load({ SITE_URL: "https://example.test", SITE_MODE: "firewood" });
    expect(sitemap().map((p) => p.url)).toEqual(["https://example.test/", "https://example.test/gutters", ...services("https://example.test")]);
  });

  it("lists only the gutter site while firewood is switched off, whatever the environment says", async () => {
    const { sitemap } = await load({ SITE_URL: "https://example.test", SITE_MODE: "firewood", FIREWOOD_PREVIEW: "true" }, "off");
    expect(sitemap().map((p) => p.url)).toEqual(["https://example.test/", ...services("https://example.test")]);
  });
});

describe("service pages", () => {
  const pages = ["gutter-cleaning", "window-cleaning", "gutter-guards"];

  it("each have their own title, description and canonical, and a breadcrumb", () => {
    const titles = new Set<string>();
    for (const page of pages) {
      const src = readFileSync(`app/${page}/page.tsx`, "utf8");
      expect(src, page).toMatch(/alternates: \{ canonical: path \}/);
      expect(src, page).toMatch(/description: `/);
      expect(src, page).toContain("serviceJsonLd(");
      titles.add(src.match(/title: "([^"]+)"/)![1]!);
    }
    expect(titles.size).toBe(pages.length);
    expect(readFileSync("components/service/ServicePage.tsx", "utf8")).toContain('aria-label="Breadcrumb"');
  });

  it("are crawlable: nothing marks them noindex", () => {
    for (const page of pages) expect(readFileSync(`app/${page}/page.tsx`, "utf8")).not.toContain("index: false");
  });

  it("publish no gutter guard price and no installation steps", () => {
    const src = readFileSync("app/gutter-guards/page.tsx", "utf8") + readFileSync("components/guards/GuardsSection.tsx", "utf8");
    expect(src).not.toMatch(/\$\d/);
    expect(src.toLowerCase()).not.toMatch(/step \d|fasten|screw|bracket|hanger/);
  });
});

describe("llms.txt", () => {
  it("summarises the three services from content/, with every link on the configured address", async () => {
    const { llms } = await load({ SITE_URL: "https://example.test" });
    const text = llms();
    expect(text.startsWith("# Keystone Gutter Glow\n")).toBe(true);
    for (const path of ["/gutter-cleaning", "/window-cleaning", "/gutter-guards", "/booking"]) expect(text).toContain(`(https://example.test${path})`);
    expect(text).toContain("$176");
    expect(text).toContain("$247");
    expect(text).toContain("Large 2+ story home custom quote");
    const links = text.match(/\(https?:\/\/[^)]+\)/g) ?? [];
    expect(links.filter((l) => !l.startsWith("(https://example.test"))).toEqual([]);
    // Promises nothing about rankings or traffic
    expect(text.toLowerCase()).not.toMatch(/rank|guaranteed traffic|#1|number one/);
  });

  it("is served as plain text", async () => {
    await load({ SITE_URL: "https://example.test" });
    const res = (await import("@/app/llms.txt/route")).GET();
    expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await res.text()).toContain("## Services");
  });
});

describe("JSON-LD", () => {
  it("builds every link from the configured address and invents nothing", async () => {
    const { schema } = await load({ SITE_URL: "https://example.test" });
    for (const graph of [schema.homeJsonLd(), schema.firewoodJsonLd("/firewood"), ...(["gutter", "window", "guards"] as const).map((id) => schema.serviceJsonLd(id))]) {
      const text = JSON.stringify(graph);
      expect(JSON.parse(text)).toEqual(graph);
      const urls = text.match(/https?:\/\/[^"]+/g) ?? [];
      expect(urls.filter((u) => !u.startsWith("https://example.test") && !u.startsWith("https://schema.org"))).toEqual([]);
      // No street address, coordinates, hours, ratings or reviews: none are confirmed.
      for (const key of ['"address"', '"geo"', '"openingHours', '"aggregateRating"', '"review"']) expect(text).not.toContain(key);
    }
  });

  it("doesn't mention firewood in the home page markup while it's switched off", async () => {
    const on = await load({ SITE_URL: "https://example.test", FIREWOOD_PREVIEW: "true" });
    expect(JSON.stringify(on.schema.homeJsonLd())).toContain("Firewood delivery");
    const off = await load({ SITE_URL: "https://example.test", FIREWOOD_PREVIEW: "true" }, "off");
    expect(JSON.stringify(off.schema.homeJsonLd()).toLowerCase()).not.toContain("firewood");
  });

  it("describes the business, its service and its FAQ on the home page", async () => {
    const { schema } = await load({ SITE_URL: "https://example.test" });
    const types = (schema.homeJsonLd()["@graph"] as Array<{ "@type": string }>).map((n) => n["@type"]);
    expect(types).toEqual(["WebSite", "HomeAndConstructionBusiness", "Service", "Service", "Service", "FAQPage"]);
  });

  it("gives each service page its service, its own questions and a breadcrumb", async () => {
    const { schema } = await load({ SITE_URL: "https://example.test" });
    const { gutterFaqs, windowFaqs, guardFaqs } = await import("@/content/faqs");
    type Node = { "@type": string; offers?: Array<{ price?: number; name: string }>; mainEntity?: Array<{ name: string }>; itemListElement?: Array<{ item: string }> };
    const lists = { gutter: gutterFaqs, window: windowFaqs, guards: guardFaqs };
    for (const id of ["gutter", "window", "guards"] as const) {
      const graph = schema.serviceJsonLd(id)["@graph"] as Node[];
      expect(graph.map((n) => n["@type"])).toEqual(["HomeAndConstructionBusiness", "Service", "FAQPage", "BreadcrumbList", "WebPage", "WebSite"]);
      expect(graph[2]!.mainEntity!.map((q) => q.name)).toEqual(lists[id].map((f) => f.q));
      const pageUrl = `https://example.test/${{ gutter: "gutter-cleaning", window: "window-cleaning", guards: "gutter-guards" }[id]}`;
      expect(graph[3]!.itemListElement!.map((i) => i.item)).toEqual(["https://example.test/", pageUrl]);
      expect(graph[1]).toMatchObject({ "@id": `${pageUrl}#service`, mainEntityOfPage: { "@id": `${pageUrl}#webpage` }, areaServed: expect.arrayContaining([{ "@type": "Place", name: "Jamison, PA" }]) });
      expect(graph[4]).toMatchObject({ "@id": `${pageUrl}#webpage`, mainEntity: { "@id": `${pageUrl}#service` }, breadcrumb: { "@id": `${pageUrl}#breadcrumb` }, isPartOf: { "@id": "https://example.test/#website" } });
      expect(graph[5]).toMatchObject({ "@id": "https://example.test/#website", publisher: { "@id": "https://example.test/#business" } });
    }
    const offers = (id: "window" | "guards") => (schema.serviceJsonLd(id)["@graph"] as Node[])[1]!.offers;
    // Windows: only the priced sizes. Gutter guards: no offer at all, since there's no price.
    expect(offers("window")!.map((o) => o.price)).toEqual([176, 247]);
    expect(offers("guards")).toBeUndefined();
  });

  it("adds a breadcrumb on /firewood but not when firewood is the home page", async () => {
    const { schema } = await load({ SITE_URL: "https://example.test" });
    const types = (path: string) => (schema.firewoodJsonLd(path)["@graph"] as Array<{ "@type": string }>).map((n) => n["@type"]);
    expect(types("/firewood")).toEqual(["HomeAndConstructionBusiness", "Service", "BreadcrumbList"]);
    expect(types("/")).toEqual(["HomeAndConstructionBusiness", "Service"]);
  });
});

describe("FAQ", () => {
  it("keeps the new window, gutter guard and vacuum answers to about 40–60 words", async () => {
    vi.resetModules();
    const { windowFaqs, guardFaqs, gutterFaqs } = await import("@/content/faqs");
    const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
    for (const f of [...windowFaqs, ...guardFaqs, gutterFaqs.find((f) => f.q.startsWith("Why vacuum"))!]) {
      expect(words(f.a), f.q).toBeGreaterThanOrEqual(38);
      expect(words(f.a), f.q).toBeLessThanOrEqual(62);
    }
  });

  it("quotes the window prices and rules from content/windows.ts", async () => {
    vi.resetModules();
    const { faqs } = await import("@/content/faqs");
    const { windowPolicies } = await import("@/content/windows");
    const text = faqs.map((f) => f.a).join(" ");
    expect(text).toContain("$176");
    expect(text).toContain("$247");
    expect(text).toContain(windowPolicies.interiorHome);
  });

  it("quotes the current prices", async () => {
    vi.resetModules();
    const { faqs } = await import("@/content/faqs");
    const { packages, rinse } = await import("@/content/pricing");
    const cost = faqs.find((f) => f.q === "How much does gutter cleaning cost?")!.a;
    for (const p of packages) expect(cost).toContain(`$${p.price}`);
    expect(cost).toContain(`$${rinse.price}`);
  });
});
