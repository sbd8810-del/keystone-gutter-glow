import { directoryPath } from "@/content/townGuides";
import { areaCounties, countyName, serviceRadius } from "@/content/area";
import { BOOKING_PATH, services } from "@/content/catalog";
import { guardGuarantee, guards } from "@/content/guards";
import { legalPaths } from "@/content/legalPaths";
import { planRules } from "@/content/plans";
import { packages, rinse } from "@/content/pricing";
import { referralPaths } from "@/content/referral";
import { isFirewoodVisible } from "@/content/season";
import { site } from "@/content/site";
import { windowPolicies, windowSizes } from "@/content/windows";
import { publicUrl } from "@/lib/env";

// The text of /llms.txt (app/llms.txt/route.ts): a plain-text summary of the site for AI
// assistants and crawlers that read it (https://llmstxt.org). Built from content/, like the pages
// and the JSON-LD, so it says nothing the site doesn't. No ranking, citation or traffic is
// promised by having it.

const url = (path: string) => `${publicUrl}${path}`;

export function llmsText(): string {
  const gutterPrices = packages.map((p) => `${p.name} ${p.isFrom ? "from " : ""}$${p.price}`).join(", ");
  const windowPrices = windowSizes.map((s) => `${s.name} ${s.price === null ? "custom quote" : `$${s.price}`}`).join(", ");
  const counties = areaCounties.map((c) => `${countyName(c)}, ${c.state}`).join("; ");

  const lines = [
    `# ${site.name}`,
    "",
    `> ${site.legalName} is a residential gutter and window cleaning business based in ${site.centerTown}, ${site.county}, Pennsylvania, owned by ${site.owner}. It cleans gutters by vacuum, cleans windows by hand, and installs gutter guards by quote, within ${serviceRadius.miles} miles of ${site.centerTown}, in Pennsylvania only.`,
    "",
    "## Services",
    "",
    `- [Gutter cleaning](${url(services.gutter.path)}): every gutter run vacuumed out from the ground with a carbon pole, downspouts cleared and flow-tested, before-and-after photos when conditions allow. Prices: ${gutterPrices}. Optional ${rinse.name.toLowerCase()} +$${rinse.price}. Recurring plans (quarterly, every 4 or 6 months, or once a year) take ${planRules.discountPercent}% off every gutter cleaning.`,
    `- [Window cleaning](${url(services.window.path)}): traditional window cleaning by hand (microfiber pre-wash, squeegee, lint-free detailing, extension poles for high windows). Exterior prices: ${windowPrices}. Interior cleaning is by quote. One-time or quarterly (every three months); quarterly takes ${planRules.discountPercent}% off every cleaning. ${windowPolicies.screens} ${windowPolicies.interiorHome}`,
    `- [Gutter guard installation](${url(services.guards.path)}): quote only, no published price. ${guards.quoteOnly} ${guards.includedCleaning} ${guardGuarantee.text}`,
    "",
    "## Booking and contact",
    "",
    `- [Book online](${url(BOOKING_PATH)}): any combination of gutter cleaning, window cleaning and gutter guards in one form. Gutters and windows with a published price are booked on a day; large homes' windows, interior windows and gutter guards are sent as quote requests, which are not bookings.`,
    `- Phone (calls and texts): ${site.phone.display}`,
    `- Email: ${site.email}`,
    `- Payment is due after the work is done, by invoice. Nothing is charged when booking. Rescheduling is free with ${site.policies.freeRescheduleHours} hours' notice.`,
    "",
    "## Service area",
    "",
    `- Within ${serviceRadius.miles} miles of ${site.centerTown}, PA, Pennsylvania only (no New Jersey). Counties reached: ${counties}.`,
    `- [All towns and eligible ZIP codes](${url(directoryPath)})`,
    `- [ZIP check and map](${url("/")}#area)`,
    "",
    "## More",
    "",
    `- [Home page](${url("/")})`,
    `- [Refer a neighbor](${url(referralPaths.refer)})`,
    ...(isFirewoodVisible() ? [`- [Firewood delivery](${url("/firewood")})`] : []),
    `- [Terms of Service](${url(legalPaths.terms)})`,
    `- [Privacy Policy](${url(legalPaths.privacy)})`,
    `- [Recurring Plan Terms](${url(legalPaths.planTerms)})`,
    "",
  ];
  return lines.join("\n");
}
