// Window cleaning: traditional, by hand. Prices, scope and policies from Sam's brief (2026-12-20).
// The booking form, the server, the FAQ, the schema and /llms.txt all read from here.
//
// OPEN QUESTIONS (README "Questions still open"). Nothing below invents an answer:
//  - What "Interior" means (inside only, or inside plus outside) and what it costs. Until
//    `interior.prices` is filled in, choosing Interior turns the booking into a quote request.
//  - The $175 / $250 prices are applied to Exterior only. If they were meant for inside and out,
//    change `interior` and say so on the page.
//  - What counts as a "large" home for windows (`windowSizes` "large" `fits`).
//  - What happens when the tempered-glass check finds tempered glass (`tempered.ifTempered`).

export type WindowSizeId = "one-story" | "two-story" | "large";
export type WindowScopeId = "exterior" | "interior";

export interface WindowSize {
  id: WindowSizeId;
  name: string;
  /** Short "is this my house?" line */
  fits: string;
  /** Whole dollars, exterior only. null: a custom quote, never a price */
  price: number | null;
}

export const windowSizes: WindowSize[] = [
  { id: "one-story", name: "1-story home", fits: "Ranches, bungalows, single-level homes", price: 175 },
  { id: "two-story", name: "2-story home", fits: "Colonials, split-levels, townhomes with two floors", price: 250 },
  {
    id: "large",
    name: "Large 2+ story home",
    // CONFIRM with Jimmy: the brief asks what makes a home "large".
    fits: "Three floors, or far more glass than a typical two-story",
    price: null,
  },
];

export interface WindowScope {
  id: WindowScopeId;
  label: string;
  detail: string;
}

export const windowScopes: WindowScope[] = [
  { id: "exterior", label: "Exterior only", detail: "The outside of the glass." },
  { id: "interior", label: "Interior", detail: "Inside the house too. Someone has to be home." },
];

/**
 * What Interior covers and costs. NOT CONFIRMED: Sam's brief asks whether it means inside only or
 * inside plus outside. With `prices` null, the site shows no price for it and Interior is sent as a
 * quote request, never as a booked appointment.
 */
export const interior = {
  confirmed: false,
  /** "inside-and-out" or "inside-only", once confirmed */
  meaning: null as null | "inside-and-out" | "inside-only",
  /** Whole dollars by home size, once confirmed. Large homes are always a quote. */
  prices: null as null | Record<"one-story" | "two-story", number>,
};

export const windowPolicies = {
  screens: "All window screens must be removed prior to our arrival.",
  screenNoteLabel: "Unable to remove your screens? Leave us a note here so our crew knows ahead of time.",
  interiorHome: "Someone must be home during the appointment for interior window cleaning.",
};

/** The tempered-glass check before any scraping. The check itself is approved; what follows it isn't yet. */
export const tempered = {
  check:
    "Before a scraper touches any pane, we look for the tempered-glass stamp etched in a corner of the glass.",
  // CONFIRM with Jimmy, then show it on the window page and in the FAQ. Left out until then.
  ifTempered: null as string | null,
};

export const windowSizeIds = windowSizes.map((s) => s.id);

export function getWindowSize(id: string): WindowSize | undefined {
  return windowSizes.find((s) => s.id === id);
}

export function getWindowScope(id: string): WindowScope | undefined {
  return windowScopes.find((s) => s.id === id);
}

/**
 * The price of a window cleaning, or null when it can only be quoted: a large home, or Interior
 * before its price is confirmed. The server uses this to decide between booking and quote request.
 */
export function windowPrice(size: WindowSizeId, scope: WindowScopeId): number | null {
  const s = getWindowSize(size);
  if (!s || s.price === null) return null;
  if (scope === "exterior") return s.price;
  if (!interior.prices || size === "large") return null;
  return interior.prices[size as "one-story" | "two-story"] ?? null;
}

/** "Exterior only, 2-story home" */
export function windowLabel(size: string, scope: string): string {
  return `${getWindowScope(scope)?.label ?? scope}, ${getWindowSize(size)?.name ?? size}`;
}

/** The lowest window price on the site, for "from $175" lines */
export const windowStartingPrice = Math.min(...windowSizes.map((s) => s.price ?? Infinity));

/** The traditional process, in the brief's order. Shown in Process and on /window-cleaning. */
export const windowSteps = [
  {
    n: 1,
    title: "Pre-wash and agitate",
    body: "A microfiber window mop or scrubber goes into cleaning solution in a 6-gallon rectangular bucket, then over the whole pane. That loosens the film, pollen and spots before anything is pulled off the glass.",
  },
  {
    n: 2,
    title: "Squeegee in overlapping passes",
    body: "A Moerman or Ettore squeegee takes the water off in controlled passes, each one overlapping the last, so no stripe of solution is left to dry between them.",
  },
  {
    n: 3,
    title: "Reach the high windows",
    body: "Second-floor glass gets the same mop and squeegee, on an aluminum extension pole.",
  },
  {
    n: 4,
    title: "Detail the edges",
    body: "Lint-free surgical huck towels wipe the frames, corners and the edges a squeegee can't reach. If something is stuck to the glass, the tempered-glass check comes before any scraper.",
  },
];

export type WindowToolId = "squeegee" | "mop" | "bucket" | "pole" | "towels";

export interface WindowTool {
  id: WindowToolId;
  name: string;
  /** Where it comes in, in a few words */
  step: string;
  body: string;
}

/** The hand-tool kit, for the toolkit viewer. Brand names are what Jimmy's brief names. */
export const windowTools: WindowTool[] = [
  {
    id: "squeegee",
    name: "Moerman or Ettore squeegee",
    step: "Step 2",
    body: "A metal channel holding a rubber blade. The blade does the real work: it lifts the dirty water off the glass in one pull. A nicked blade leaves a thin line of water behind, which is why the edge matters more than the handle.",
  },
  {
    id: "mop",
    name: "Microfiber mop and scrubber",
    step: "Step 1",
    body: "A sleeve of microfiber on a T-bar. It holds the solution and scrubs the film loose so the squeegee has something to take away.",
  },
  {
    id: "bucket",
    name: "6-gallon rectangular bucket",
    step: "Step 1",
    body: "Rectangular so the full width of a mop or squeegee fits in it. It holds the cleaning solution for the job.",
  },
  {
    id: "pole",
    name: "Aluminum extension pole",
    step: "Step 3",
    body: "Takes the same mop and squeegee up to the second floor, so the high windows get the same hand process as the low ones.",
  },
  {
    id: "towels",
    name: "Surgical huck towels",
    step: "Step 4",
    body: "Woven cotton towels that leave no lint behind. They finish the frames, corners and edges.",
  },
];
