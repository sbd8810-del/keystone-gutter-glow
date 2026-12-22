// Gutter guard installation. Sam's brief (2026-12-20): Keystone installs gutter guards, every
// installation comes with a full vacuum gutter cleaning, and every price is a personal quote.
// No installation steps, no product claims and no prices are published, on purpose.
//
// OPEN QUESTION (README "Questions still open"): the exact conditions of the 24-hour guarantee.
// The wording below is the client's, word for word. `conditions` is what the site says about it
// until Jimmy confirms; it says nothing he hasn't.

export const guards = {
  name: "Gutter guard installation",
  /** What one is, for someone who has never heard of it. General on purpose: no product, no promises. */
  what: "A gutter guard is a cover that sits over the top of your gutter. Rain still runs in and drains away, but leaves and twigs stay out, so the gutter doesn't fill up with them.",
  includedCleaning: "Every gutter guard installation comes with a free full vacuum gutter cleaning.",
  quoteOnly: "Every house is quoted on its own. Send a request and Jimmy will get back to you with a price for yours.",
};

export const guardGuarantee = {
  /** The client's wording, word for word. */
  text: "Submit your request and we will get back to you within less than 24 hours—or you get $200 off your installation fee.",
  hours: 24,
  creditDollars: 200,
  /** Flip to true once Jimmy has confirmed the conditions below (and they're shown under the guarantee). */
  confirmed: false,
  /** CONFIRM: what "get back to you" means (call, text or email), weekends and holidays, and whether the $200 needs a booked installation. */
  conditions: null as string | null,
};

/** The services a gutter guard request can also ask about. */
export const guardInterests = [
  { id: "gutter", label: "A gutter cleaning sooner, before the guards go in" },
  { id: "window", label: "Window cleaning" },
] as const;

export type GuardInterestId = (typeof guardInterests)[number]["id"];
