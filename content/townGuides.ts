import { areaZips } from "./area";
import type { Faq } from "./faqs";
import { getPackage, priceLabel, rinse } from "./pricing";
import { getWindowSize, windowPolicies } from "./windows";

// Editorial allowlist. A ZIP or alias alone never creates a route.
// Keep local advice scoped to the named municipality, which may cover only part of a ZIP.
interface Guide {
  name: string;
  title: string;
  headline: string;
  description: string;
  intro: string;
  heading: string;
  advice: [string, string];
  source: { label: string; url: string };
  questions: [Faq, Faq];
  example: "oak" | "pine";
}

const guides: Guide[] = [
  {
    name: "Doylestown",
    headline: "Gutter & window cleaning",
    title: "Gutter & Window Cleaning in Doylestown, PA",
    description: "Check gutter and window cleaning prices in Doylestown, PA. Check both ZIPs, plan around leaf pickup and book online or ask for a gutter guard quote.",
    intro: "We serve both Doylestown ZIPs. If rain spills over one corner, tell us which side of the house and whether water comes out at the bottom of that downspout.",
    heading: "Planning around borough leaf pickup",
    advice: [
      "Doylestown Borough collects loose leaves by district. The borough asks residents to keep piles on the yard side of the curb where possible, with sticks and other debris out. Check the collection map for your street. A Doylestown mailing address alone doesn’t tell you which schedule applies.",
      "You can book the roof gutters separately from your yard cleanup. We take the wet material away in our vacuum tank. If the trees above the roof are still dropping leaves and the gutters drain freely, a visit after the main drop can catch more of them in one pass.",
    ],
    source: { label: "Doylestown Borough leaf collection map and rules", url: "https://www.doylestownborough.net/pages/have-leaves-picked-up/" },
    questions: [
      { q: "Does the cleaning include the short gutter over my porch?", a: "Yes. We vacuum the short runs over porches and garages along with the front and back of the house. Mention any section that’s hard to reach when you book." },
      { q: "Which price fits a split-level?", a: `Choose two-story for a standard split-level. Gutter cleaning is ${priceLabel(getPackage("two-story")!)} and exterior windows are $${getWindowSize("two-story")!.price}. Ask for a quote if the roofline is complicated or there’s substantially more glass.` },
    ],
    example: "oak",
  },
  {
    name: "Jamison",
    headline: "Vacuum gutter cleaning",
    title: "Gutter Cleaning & Window Washing in Jamison, PA",
    description: "Book a vacuum gutter cleaning from our Jamison base. See what the downspout test covers, prepare for window washing or arrange a gutter guard measurement.",
    intro: "Jamison is our home base. If your address says Warwick, use the ZIP on your mail to check coverage. You can choose a day online for gutters, windows or both.",
    heading: "Where does the water go after the downspout?",
    advice: [
      "Warwick Township monitors storm sewer outlets for flow during dry weather. If you see water coming from a public outfall on a dry day, the township has a reporting contact. A roof gutter appointment covers a different part of the system.",
      "At home, look from ground level for a joint that leaks when it rains or water spilling over the top. Tell Jimmy if the downspout feeds a buried line so he knows where the visible section ends. We clear the opening and run water through each downspout.",
    ],
    source: { label: "Warwick Township stormwater contacts", url: "https://warwick-bucks.com/stormwater-management/" },
    questions: [
      { q: "Can I leave for work before Jimmy arrives?", a: `For gutter cleaning, yes. Please leave a clear path to the back of the house. ${windowPolicies.interiorHome}` },
      { q: "Can I see what came out without climbing up?", a: "When daylight and weather allow, we take photos along the gutter runs before and after vacuuming and send them to you. Mention any particular corner you’re concerned about." },
    ],
    example: "pine",
  },
  {
    name: "Hatfield",
    headline: "Gutter & downspout cleaning",
    title: "Gutter & Downspout Cleaning in Hatfield, PA",
    description: "Downspout clearing and a water test come with gutter cleaning in Hatfield. See exterior window rates, ask about stubborn spots or request a guard quote.",
    intro: "If your downspout barely runs in a storm, book gutter cleaning. Clearing and testing the downspouts is included. The optional rinse is for grit left in the gutter trough.",
    heading: "White spots on windows near a sprinkler?",
    advice: [
      "For Hatfield homes supplied by North Penn Water Authority, water hardness varies across the system. Calcium and magnesium in water can leave deposits when droplets dry. A row of pale marks on the lower panes facing a sprinkler is worth pointing out before the visit.",
      "Tell Jimmy which windows get sprayed and whether the marks persist after washing. Our standard hand wash covers the glass and edges. Ask about stubborn deposits before booking so you know what a regular cleaning can do.",
    ],
    source: { label: "North Penn Water Authority’s guide to water hardness", url: "https://npwa.org/about-your-water/" },
    questions: [
      { q: "Is the water test an extra charge?", a: `No. We run water down every downspout as part of the cleaning. The separate $${rinse.price} rinse flushes fine residue along the bottom of the gutter after vacuuming.` },
      { q: "Should I book a cleaning for a downspout that has pulled away?", a: "A loose or detached pipe needs a repair. We clean and check flow, but we don’t reattach or replace downspouts. Call before picking a date if you’re unsure which service you need." },
    ],
    example: "pine",
  },
  {
    name: "Chalfont",
    headline: "Gutter cleaning & guards",
    title: "Gutter Cleaning, Guards & Windows in Chalfont, PA",
    description: "Plan a Chalfont gutter cleaning around leaf fall, compare a vacuum visit with a guard installation and check exterior window prices before booking.",
    intro: "Deciding between another cleaning and a gutter cover? If you want guards soon, start with a measurement. Every installation includes a full vacuum cleaning.",
    heading: "Separating twigs from fall leaves",
    advice: [
      "Chalfont Borough’s special curbside leaf pickups are for leaves in biodegradable bags. The borough excludes twigs and trimmings from those pickups and lists separate yard waste options. Check the current rules if you’re pruning at the same time.",
      "Twigs caught across a downspout opening can hold a mat of wet leaves even after the yard is clear. If a section overflows, tell us where. We remove the material from the roof gutters and take it with us, so you don’t need to sort or bag it.",
    ],
    source: { label: "Chalfont Borough leaf and yard waste guidance", url: "https://chalfontborough.com/trash-recycling-republic-services/" },
    questions: [
      { q: "Do I need to wait for the guard quote if water is spilling over?", a: "You can book a separate cleaning sooner. A measurement request alone doesn’t schedule a cleaning. Tell Jimmy about the overflow when you request the quote." },
      { q: "What if the upstairs screens won’t come out?", a: `${windowPolicies.screens} Use the screen note on the booking form to flag a stuck or unreachable one so you can discuss it ahead of time.` },
    ],
    example: "oak",
  },
  {
    name: "Warminster",
    headline: "Gutter care & window washing",
    title: "Gutter & Window Cleaning in Warminster, PA",
    description: "Book cleaning for a Warminster home, check coverage for Ivyland or Hartsville addresses and see when to request a gutter guard quote instead of repairs.",
    intro: "The Warminster ZIP is also listed under Ivyland and Hartsville in our coverage checker. We vacuum existing gutters, clean windows by hand and quote guard installation after measuring.",
    heading: "If a downspout feeds a rain garden",
    advice: [
      "Warminster Township suggests rain gardens and barrels to collect runoff on your property. If you have one, point out the downspout that supplies it and the route of any extension across the yard.",
      "Before your appointment, note whether the gutter spills over at the roof edge or the water pools only after it reaches the garden. That distinction helps us understand what you’re seeing. A cleaning clears the roof drainage path but won’t change how fast soil absorbs water.",
    ],
    source: { label: "Warminster Township runoff guidance", url: "https://warminstertownship.org/stormwater-management" },
    questions: [
      { q: "Do you install new gutters or fix leaking seams?", a: "We install covers on existing gutters. For new gutter runs, broken seams or roof repairs, you’ll need a repair or replacement contractor. If leaves are blocking the flow, book a cleaning." },
      { q: "Can you reach windows above a planting bed?", a: "We use extension poles for high panes. Let us know the depth of the bed and what sits below the window so we can discuss access before you book." },
    ],
    example: "pine",
  },
  {
    name: "Warrington",
    headline: "Window & gutter cleaning",
    title: "Gutter Cleaning & Window Service in Warrington, PA",
    description: "Check Warrington cleaning prices, see who handles debris and book gutters and windows together. Gutter guards include a cleaning and require a measurement.",
    intro: "Tidying the yard and washing the windows in the same week? Finish any dusty trimming first, then pick a day for the gutters and exterior glass together.",
    heading: "What to do with debris after trimming",
    advice: [
      "Warrington Township permanently closed its leaf and yard waste site. The township directs residents to check with their trash hauler for yard debris removal. If you’re cutting back branches over the roof, confirm how to put those clippings out.",
      "The debris inside the gutters leaves with us in a sealed tank. You don’t need to arrange a pickup for it. Leave space for the cart and hose beside the house, especially if branches are stacked along the path to a rear gate.",
    ],
    source: { label: "Warrington Township yard waste options", url: "https://www.warringtontownship.org/departments/public_works/leaf_site_yard_waste_disposal.php" },
    questions: [
      { q: "Can you take a pile of cut branches with the gutter debris?", a: "Our vacuum service covers the gutter runs and downspouts. Keep yard debris separate and arrange collection with your hauler." },
      { q: "How should I prepare for a combined visit?", a: `Clear the path to the gutters and windows and move furniture away from low panes. ${windowPolicies.screens} If you also need the insides done, request a quote and plan to be home.` },
    ],
    example: "oak",
  },
  {
    name: "Feasterville-Trevose",
    headline: "Gutter cleaning",
    title: "Gutter Cleaning in Feasterville-Trevose, PA",
    description: "Check the ZIP for Feasterville and Trevose, see what to do about a blocked street drain and book gutter or window cleaning. Guard estimates by request.",
    intro: "Feasterville, Trevose and Lower Southampton share an entry in our ZIP checker. Use the address where the work is needed, especially if your billing address is different.",
    heading: "Overflow at the roof or at the street?",
    advice: [
      "Lower Southampton Township provides a stormwater complaint form and a Public Works contact for runoff problems. If the street inlet is backing up while your downspouts discharge normally, use the township’s reporting instructions.",
      "For a spill at the eaves, note the nearest window or door. If it happens above an entryway, tell us whether a porch roof sits below that gutter. That helps Jimmy plan access to the upper run as well as the porch.",
    ],
    source: { label: "Lower Southampton stormwater reporting form", url: "https://lowersouthamptontownship.org/stormwater-management/" },
    questions: [
      { q: "Can I enter just Trevose in the coverage checker?", a: "Yes. Both shorter names show the combined postal name. Use the five-digit service ZIP when you book to confirm eligibility." },
      { q: "What if the glass under the overflow is streaked?", a: "Window washing is a separate service. Choose both cleanings for the same visit if you want the exterior panes washed as well. Flag any dried deposits before your appointment." },
    ],
    example: "pine",
  },
  {
    name: "Hatboro",
    headline: "Window washing & gutter care",
    title: "Window & Gutter Cleaning in Hatboro, PA",
    description: "See how Hatboro townhome prices work for gutters and exterior windows, plan side or rear access, and schedule cleaning or ask about gutter guards.",
    intro: "For a two-floor townhome, choose the townhome package for gutters and the two-story size for exterior windows. If the rear gate is shared, arrange access before the visit.",
    heading: "Keeping the route to the backyard clear",
    advice: [
      "Hatboro Borough Public Works accepts yard waste on regular trash collection days. It asks residents to separate biodegradable yard bags from trash and recycling and bundle sticks. If collection and cleaning fall on the same day, keep the bundles clear of the side path.",
      "Walk the route from the driveway to the rear gutter. A locked gate or a narrow passage can limit where we can position the vacuum pole. If the only access is across a neighbor’s property, call before scheduling to discuss permission and a workable route.",
    ],
    source: { label: "Hatboro Borough Public Works collection guidance", url: "https://myhatboro.org/public-works/" },
    questions: [
      { q: "What would those two townhome cleanings cost?", a: `For a standard two-floor townhome, a one-time gutter cleaning is ${priceLabel(getPackage("townhome")!)} and exterior window cleaning is $${getWindowSize("two-story")!.price}. Interior glass and unusually large homes need a quote.` },
      { q: "What if the association handles part of the roofline?", a: "Check which sections you’re responsible for and whether the association needs to approve work on a shared gutter. Tell Jimmy which runs are yours before arranging cleaning or a guard measurement." },
    ],
    example: "oak",
  },
];

export const directoryPath = "/service-areas";

export function townSlug(name: string) {
  return name.toLowerCase().replace(/ +/g, "-") + "-pa";
}

export const townGuides = guides.map((guide) => {
  const zips = areaZips.filter((z) => z.name === guide.name).map((z) => z.zip);
  if (!zips.length) throw new Error(`No service ZIP for ${guide.name}`);
  const slug = townSlug(guide.name);
  return { ...guide, slug, zips, path: `${directoryPath}/${slug}` };
});

export type TownGuide = (typeof townGuides)[number];
