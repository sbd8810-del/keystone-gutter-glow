import { describe, expect, it } from "vitest";
import { areaPlaces, areaZips, lookupArea } from "@/content/area";
import { directoryPath, townGuides, townSlug } from "@/content/townGuides";
import { publicUrl } from "@/lib/env";
import { areaJsonLd, serviceJsonLd } from "@/lib/schema";
import { serviceIds, services } from "@/content/catalog";
import sitemap from "@/app/sitemap";

describe("Pennsylvania service areas", () => {
  it("keeps postal names and aliases separate and serves exactly the approved ZIPs", () => {
    expect(areaPlaces).toHaveLength(59);
    expect(new Set(areaPlaces.map(townSlug)).size).toBe(59);
    expect(new Set(areaZips.map((z) => z.zip)).size).toBe(71);
    for (const { zip, state, name, aka } of areaZips) {
      expect(state).toBe("PA");
      for (const input of [zip, ...(aka ?? [])]) {
        expect(lookupArea(input)).toEqual({ status: "yes", town: name });
      }
    }
  });

  it("publishes only authored guides and the directory", () => {
    const listed = sitemap().map((p) => p.url).filter((url) => url.startsWith(publicUrl + directoryPath));
    expect(listed).toEqual([publicUrl + directoryPath, ...townGuides.map((g) => publicUrl + g.path)]);
    expect(townGuides.length).toBeGreaterThanOrEqual(8);
    for (const key of ["path", "title", "description", "heading", "intro"] as const) {
      expect(new Set(townGuides.map((g) => g[key])).size).toBe(townGuides.length);
    }
    for (const g of townGuides) {
      expect(g.path).toMatch(/^\/service-areas\/[a-z]+(?:-[a-z]+)*-pa$/);
      expect(g.zips).toEqual(areaZips.filter((z) => z.name === g.name).map((z) => z.zip));
      expect(g.title).toContain(g.name);
      expect(g.description).toContain(g.name.split("-")[0]!);
      expect(new URL(g.source.url).protocol).toBe("https:");
      expect(g.questions).toHaveLength(2);
    }
  });

  it("uses a single business ID, verified places, canonical services and matching breadcrumbs", () => {
    for (const guide of [undefined, ...townGuides]) {
      const graph = areaJsonLd(guide)["@graph"];
      const business = graph.filter((node) => node["@type"] === "HomeAndConstructionBusiness");
      expect(business).toHaveLength(1);
      expect(business[0]).toMatchObject({
        "@id": `${publicUrl}/#business`,
        areaServed: areaPlaces.map((name) => ({ "@type": "Place", name: `${name}, PA` })),
      });
      for (const key of ["address", "geo", "aggregateRating", "review"]) expect(business[0]).not.toHaveProperty(key);
      const paths = ["/", directoryPath, ...(guide ? [guide.path] : [])];
      expect(graph[1]).toMatchObject({
        itemListElement: paths.map((path, i) => ({ position: i + 1, item: publicUrl + path })),
      });
      expect(graph[2]).toMatchObject({
        url: publicUrl + paths.at(-1),
        about: serviceIds.map((id) => ({
          "@id": serviceJsonLd(id)["@graph"][1]!["@id"], url: publicUrl + services[id].path,
          provider: { "@id": `${publicUrl}/#business` },
        })),
      });
    }
  });
});
