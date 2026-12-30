import { areaPlaces, serviceRadius } from "@/content/area";
import { serviceIds, services, type ServiceId } from "@/content/catalog";
import { type Faq, faqs, guardFaqs, gutterFaqs, windowFaqs } from "@/content/faqs";
import { guards } from "@/content/guards";
import { packages, rinse } from "@/content/pricing";
import { isFirewoodVisible } from "@/content/season";
import { site } from "@/content/site";
import { windowSizes, windowStartingPrice } from "@/content/windows";
import { directoryPath, type TownGuide } from "@/content/townGuides";
import { publicUrl } from "./env";

// JSON-LD for the home page, the three service pages and firewood. Everything is built from
// content/, so prices, towns and FAQs in the markup can't drift from what's on the page, and every
// URL comes from publicUrl. No street address, opening hours, coordinates, ratings or reviews are
// published: Keystone is a service-area business and none of those are confirmed. If a public
// business address or real reviews exist later, add them to the business node.
// Gutter guards carry no Offer: there is no published price, only a quote.

const bizId = () => `${publicUrl}/#business`;
const websiteId = () => `${publicUrl}/#website`;

/** Use the postal names on the directory, without implying county-wide coverage. */
function areaServed() {
  return areaPlaces.map((name) => ({ "@type": "Place", name: `${name}, ${site.state}` }));
}

function businessNode() {
  const firewood = isFirewoodVisible();
  return {
    "@type": "HomeAndConstructionBusiness",
    "@id": bizId(),
    name: site.legalName,
    alternateName: site.name,
    url: `${publicUrl}/`,
    logo: `${publicUrl}/images/keystone-logo.png`,
    image: `${publicUrl}/opengraph-image`,
    telephone: site.phone.schema,
    email: site.email,
    priceRange: `$${Math.min(...packages.map((p) => p.price), windowStartingPrice)}+`,
    description: `Residential gutter cleaning by vacuum and window cleaning by hand within ${serviceRadius.miles} miles of Jamison, Pennsylvania: much of Bucks County, eastern Montgomery County and the northern part of Philadelphia. Pennsylvania only. Gutter guard installation by quote, with a full vacuum gutter cleaning included. Online booking.${firewood ? " Firewood delivery too." : ""}`,
    areaServed: areaServed(),
    founder: { "@type": "Person", name: site.owner },
    knowsAbout: [
      "Gutter cleaning",
      "Gutter vacuuming",
      "Downspout clearing",
      "Gutter rinsing",
      "Window cleaning",
      "Gutter guard installation",
      ...(firewood ? ["Firewood delivery"] : []),
    ],
  };
}

function gutterOffers() {
  return [
    ...packages.map((p) => ({
      "@type": "Offer",
      name: `Gutter cleaning, ${p.name.toLowerCase()} home`,
      description: p.fits,
      priceCurrency: "USD",
      ...(p.isFrom
        ? { priceSpecification: { "@type": "PriceSpecification", minPrice: p.price, priceCurrency: "USD" } }
        : { price: p.price }),
    })),
    {
      "@type": "Offer",
      name: `${rinse.name} add-on`,
      description: rinse.short,
      priceCurrency: "USD",
      price: rinse.price,
    },
  ];
}

/** Exterior window cleaning at the published prices. Large homes and interior are quotes, so they're left out. */
function windowOffers() {
  return windowSizes.flatMap((s) =>
    s.price === null
      ? []
      : [{ "@type": "Offer", name: `Exterior window cleaning, ${s.name}`, description: s.fits, priceCurrency: "USD", price: s.price }],
  );
}

/** One Service node. `url` is the service's own page. */
function serviceNode(id: ServiceId) {
  const url = `${publicUrl}${services[id].path}`;
  const base = { "@id": `${url}#service`, url, provider: { "@id": bizId() }, areaServed: areaServed(), mainEntityOfPage: { "@id": `${url}#webpage` } };
  if (id === "gutter") {
    return {
      "@type": "Service",
      ...base,
      serviceType: "Gutter cleaning",
      name: "Residential gutter cleaning by vacuum",
      description:
        "Every gutter run vacuumed out from the ground with a carbon pole, downspouts cleared and flow-tested, and before-and-after photos when conditions allow. Optional rinse.",
      offers: gutterOffers(),
    };
  }
  if (id === "window") {
    return {
      "@type": "Service",
      ...base,
      serviceType: "Window cleaning",
      name: "Traditional window cleaning by hand",
      description:
        "Exterior window cleaning: each pane pre-washed with a microfiber mop, squeegeed in overlapping passes and detailed with lint-free towels, with extension poles for high windows. One time or quarterly. Large homes and interior cleaning by quote. Screens must be removed before the visit.",
      offers: windowOffers(),
    };
  }
  return {
    "@type": "Service",
    ...base,
    serviceType: "Gutter guard installation",
    name: guards.name,
    description: `${guards.includedCleaning} Every installation is quoted for the house; no price is published.`,
  };
}

function faqNode(id: string, list: Faq[]) {
  return {
    "@type": "FAQPage",
    "@id": id,
    mainEntity: list.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

const serviceFaqs: Record<ServiceId, Faq[]> = { gutter: gutterFaqs, window: windowFaqs, guards: guardFaqs };

/** JSON-LD for a service page: the business, the service, that page's questions, and the breadcrumb. */
export function serviceJsonLd(id: ServiceId) {
  const url = `${publicUrl}${services[id].path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      businessNode(),
      serviceNode(id),
      faqNode(`${url}#faq`, serviceFaqs[id]),
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${publicUrl}/` },
          { "@type": "ListItem", position: 2, name: services[id].name, item: url },
        ],
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: services[id].name,
        inLanguage: "en-US",
        mainEntity: { "@id": `${url}#service` },
        isPartOf: { "@id": websiteId() },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "WebSite",
        "@id": websiteId(),
        url: `${publicUrl}/`,
        name: site.name,
        publisher: { "@id": bizId() },
      },
    ],
  };
}

export function homeJsonLd() {
  const bizId = `${publicUrl}/#business`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${publicUrl}/#website`,
        url: `${publicUrl}/`,
        name: site.name,
        publisher: { "@id": bizId },
      },
      {
        ...businessNode(),
        potentialAction: {
          "@type": "ReserveAction",
          target: { "@type": "EntryPoint", urlTemplate: `${publicUrl}/#book` },
          result: { "@type": "Reservation", name: "Gutter or window cleaning appointment" },
        },
      },
      serviceNode("gutter"),
      serviceNode("window"),
      serviceNode("guards"),
      faqNode(`${publicUrl}/#faq`, faqs),
    ],
  };
}

/** JSON-LD for the firewood page. `path` is where it's served: /firewood, or / in firewood mode. */
export function firewoodJsonLd(path: string) {
  const pageUrl = path === "/" ? `${publicUrl}/` : `${publicUrl}${path}`;
  const graph: Record<string, unknown>[] = [
    businessNode(),
    {
      "@type": "Service",
      "@id": `${pageUrl}#firewood-delivery`,
      serviceType: "Firewood delivery",
      name: "Firewood delivered and stacked",
      description:
        "Split firewood delivered and stacked where you want it, all year, in quarter, half and full cords. Order online with a delivery date at least a week out.",
      provider: { "@id": bizId() },
      areaServed: areaServed(),
      url: pageUrl,
    },
  ];
  if (path !== "/") {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${publicUrl}/` },
        { "@type": "ListItem", position: 2, name: "Firewood delivery", item: pageUrl },
      ],
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export function areaCrumbs(guide?: TownGuide) {
  const crumbs = [{ name: "Service areas", href: directoryPath }];
  if (guide) crumbs.push({ name: guide.name, href: guide.path });
  return crumbs;
}

// Reference the canonical service entities. Never create a branch office for a postal name.
export function areaJsonLd(guide?: TownGuide) {
  const crumbs = [{ name: "Home", href: "/" }, ...areaCrumbs(guide)];
  const url = publicUrl + (guide?.path ?? directoryPath);
  return {
    "@context": "https://schema.org",
    "@graph": [
      businessNode(),
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: crumbs.map(({ name, href }, i) => ({
          "@type": "ListItem", position: i + 1, name, item: publicUrl + href,
        })),
      },
      {
        "@type": guide ? "WebPage" : "CollectionPage",
        "@id": `${url}#webpage`,
        name: guide?.title ?? "Pennsylvania service areas",
        url,
        publisher: { "@id": bizId() },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        ...(guide && { spatialCoverage: { "@type": "Place", name: `${guide.name}, PA` } }),
        about: serviceIds.map((id) => ({
          "@type": "Service", "@id": `${publicUrl}${services[id].path}#service`,
          name: services[id].name, url: publicUrl + services[id].path, provider: { "@id": bizId() },
        })),
      },
    ],
  };
}
