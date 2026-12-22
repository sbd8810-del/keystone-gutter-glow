// "How it's done": the gutter and gutter guard sides of the Process section. The window side is `windowSteps` in
// content/windows.ts. Every line here restates something the site already says elsewhere
// (content/services.ts, content/machine.ts, content/pricing.ts), so nothing new is promised.

import { rinse } from "./pricing";

export interface ProcessStep {
  n: number;
  title: string;
  body: string;
  /** Small print under the body */
  note?: string;
  /** Optional extra the customer picks */
  addOn?: boolean;
}

export const gutterSteps: ProcessStep[] = [
  {
    n: 1,
    title: "From the ground, up a pole",
    body: "The vacuum stays on its cart on the lawn and a carbon pole does the reaching, so the cleaning is done from the ground.",
  },
  {
    n: 2,
    title: "Every run, vacuumed to the bottom",
    body: "The nozzle sits on the floor of the trough. Leaves, needles and the wet, packed layer under them go up the hose into a sealed tank.",
  },
  {
    n: 3,
    title: "Downspouts cleared and tested",
    body: "We clear the opening of each one, then run water down it to make sure it actually drains.",
    note: "Before-and-after photos are taken along the way, when conditions allow.",
  },
  {
    n: 4,
    title: "A rinse, if you added it",
    body: "Water flushes the troughs and lifts the fine grit a vacuum leaves on the bottom.",
    note: `+$${rinse.price}. Worth doing at least once a year.`,
    addOn: true,
  },
];

// What a customer sees happen, not how a guard is fitted (content/guards.ts says why).
export const guardSteps: ProcessStep[] = [
  {
    n: 1,
    title: "You ask for a quote",
    body: "Send the request with your address. Nothing is booked or charged.",
  },
  {
    n: 2,
    title: "Jimmy sets up a date",
    body: "He gets back to you within less than 24 hours to pick a date for the quote.",
  },
  {
    n: 3,
    title: "He measures and gives you a price",
    body: "Guards are priced from the measurements of your gutters. If the price works for you, you pick a day for the installation.",
  },
  {
    n: 4,
    title: "Cleaned free, then covered",
    body: "The full vacuum gutter cleaning is included. The guards go on over clean gutters, so there's nothing trapped underneath.",
  },
];
