// FAQ answers rewritten from the current site's FAQ and its cancellation policy.
// The FAQPage schema is built from these lists, so every question in the markup is also on the page.
// The cost, schedule and towns answers are built from content/, so they can't drift from the page.
//
// `faqs` is the home page list. The service pages each show their own list (gutterFaqs,
// windowFaqs, guardFaqs). Window and gutter guard answers say only what Sam's brief says.

import { areaZips, serviceRadius } from "./area";
import { guardGuarantee, guards } from "./guards";
import { planAnnualTotal, planPrice, planRules, recommendedWhy } from "./plans";
import { getPackage, rinse } from "./pricing";
import { referralRules } from "./referral";
import { site } from "./site";
import { getWindowSize, windowPolicies } from "./windows";

export interface Faq {
  q: string;
  a: string;
}

const price = (id: Parameters<typeof getPackage>[0]) => getPackage(id)?.price;
const pct = planRules.discountPercent;
// The worked plan example: a two-story house every 6 months
const twoStory = getPackage("two-story")!.price;
/** Well-known places spread across the area, for the towns answer. Any not inside the circle drop out. */
const windowPrice = (id: Parameters<typeof getWindowSize>[0]) => getWindowSize(id)?.price;
const namedTowns = ["Doylestown", "Newtown", "Yardley", "Warminster", "Horsham", "Lansdale", "Quakertown", "Bensalem", "Norristown", "King of Prussia"].filter(
  (t) => areaZips.some((z) => z.name === t),
);

/* ---------- Window cleaning ---------- */

const windowCost: Faq = {
  q: "How much does window cleaning cost?",
  a: `Exterior window cleaning is $${windowPrice("one-story")} for a 1-story home and $${windowPrice("two-story")} for a 2-story home. Large homes, with three floors or far more glass than a typical two-story, get a custom quote, and so does interior cleaning for now. Quarterly cleaning is ${pct}% off each time. Nothing is charged when you book.`,
};
const windowScreens: Faq = {
  q: "Do I have to take the screens off?",
  a: `Yes. ${windowPolicies.screens} If a screen is stuck, painted in, or out of reach, say so in the note box on the booking form, under "Unable to remove your screens?", so the crew knows ahead of time.`,
};
const windowHome: Faq = {
  q: "Do I need to be home for window cleaning?",
  a: `For interior window cleaning, yes. ${windowPolicies.interiorHome} If you're not sure what your visit needs, call or text Jimmy at ${site.phone.display} before the day and he'll tell you. Either way, the screens need to be off before we arrive.`,
};
const windowHow: Faq = {
  q: "How do you clean the windows?",
  a: "By hand. A microfiber mop or scrubber pre-washes each pane with solution from a 6-gallon rectangular bucket, then a Moerman or Ettore squeegee pulls it off in overlapping passes. High windows get the same tools on an aluminum extension pole, and lint-free huck towels finish the edges. Before any scraping, we check the glass for a tempered stamp.",
};

const windowQuarterly: Faq = {
  q: "Can you clean my windows every three months?",
  a: `Yes. Quarterly cleaning is ${pct}% off each time: $${planPrice(windowPrice("one-story")!)} for a 1-story home, $${planPrice(windowPrice("two-story")!)} for a 2-story, exterior only. We set aside a year of visits when you book. You pay for the year's 4 cleanings in one payment after the first, and it renews until you cancel. There's no cancellation fee, but payments already made aren't refunded.`,
};

export const windowFaqs: Faq[] = [windowCost, windowQuarterly, windowHow, windowScreens, windowHome];

/* ---------- Gutter guards ---------- */

const guardsWhat: Faq = {
  q: "What are gutter guards?",
  a: "Covers that sit over the top of your gutters. Rain still runs in and drains away, but leaves and twigs stay out, so the gutter doesn't fill up with them. They go on after a free full vacuum gutter cleaning, which comes with every installation we do.",
};
const guardsDo: Faq = {
  q: "Do you install gutter guards?",
  a: `Yes. ${guards.includedCleaning} Installation is quoted house by house, so there's no price on the site: send the gutter guard request and Jimmy gets back to you. ${guardGuarantee.text}`,
};
const guardsCost: Faq = {
  q: "How much do gutter guards cost?",
  a: "It depends on the house, so every installation is a quote and we don't publish a price. The quote covers the full vacuum gutter cleaning that comes with every installation. Nothing is booked or charged when you ask for one, and you decide after you've seen the number.",
};

export const guardFaqs: Faq[] = [guardsWhat, guardsDo, guardsCost];

/* ---------- Gutter cleaning ---------- */

const gutterWhyVacuum: Faq = {
  q: "Why vacuum gutters instead of scooping them?",
  a: "A scoop gets the top layer and tends to leave the wet, packed layer on the bottom of the trough, and some of what comes out lands in your beds. Our nozzle sits on the floor of the gutter, so the sludge goes up the hose with the leaves and into a sealed tank on the cart.",
};

export const faqs: Faq[] = [
  {
    q: "How much does gutter cleaning cost?",
    a: `One-story homes are $${price("one-story")}, townhomes $${price("townhome")} and two-story homes $${price("two-story")}. Three floors, a big footprint or a complicated roofline start at $${price("large")}, and we confirm that price before we come out. The rinse is $${rinse.price} extra. On a recurring plan every cleaning is ${pct}% off: a two-story home is $${planPrice(twoStory)} instead of $${twoStory}. Nothing is due until the job is done.`,
  },
  {
    q: "How often should gutters be cleaned?",
    a: `${recommendedWhy} That's why we recommend every 6 months. Quarterly plans, every 4 months, or once a year are available too, and every cleaning on a plan is ${pct}% off.`,
  },
  {
    q: "Which towns do you cover?",
    a: `Anywhere within ${serviceRadius.miles} miles of our base in Jamison, in Pennsylvania, including the northern part of Philadelphia. We don't work in New Jersey. That includes ${namedTowns.slice(0, -1).join(", ")} and ${namedTowns.at(-1)}, among others. Not sure about your street? Check your ZIP in the Where we work section, or call or text.`,
  },
  windowCost,
  {
    q: "Do I need to be home?",
    a: `For a gutter cleaning, no: if we can get to the gutters, you can be at work, and the before-and-after photos come to you either way. For interior window cleaning, yes. ${windowPolicies.interiorHome} And for any window cleaning, the screens need to be off before we arrive.`,
  },
  {
    q: "Is it safe on a two-story house?",
    a: "Yes. The carbon vacuum pole goes up to 40 feet, which covers a normal two-story home with room to spare. Taller or awkward houses go through a quick quote first so we can plan for them.",
  },
  {
    q: "What does a standard gutter cleaning include?",
    a: "Vacuuming every gutter run, clearing each downspout and running water down it to check that it drains, and before-and-after photos when conditions allow. The rinse is the only extra. We clean; we don't repair or replace gutters, guards, downspouts or roofs. If we see damage while we're up there, we'll tell you.",
  },
  {
    q: "Can I put it on a schedule?",
    a: `Yes, and every cleaning on a plan is ${pct}% off. Pick quarterly, every 4 or 6 months, or once a year, when you book or from the Prices section. Windows can go on a quarterly plan too. We recommend every 6 months, to catch spring seeds and fall leaves: for a two-story home that's $${planPrice(twoStory)} a cleaning instead of $${twoStory}, or $${planAnnualTotal(planPrice(twoStory), "6-months")} for the year. You pay for the whole year up front, in one payment after the first cleaning. We set aside a day for each visit when you book, show up on it, and text or email ${planRules.noticeHours.join(" and ")} hours before; you don't need to be home. The plan renews every year until you cancel. There's no fee to cancel, but payments already made aren't refunded, including for cleanings you haven't had yet. The Recurring Plan Terms have the details.`,
  },
  {
    q: "What's the rinse, and do I need it?",
    a: "After the vacuum pass we flush the troughs with water. That lifts the fine grit and residue that sits on the bottom, the stuff a scoop never gets and a vacuum mostly gets. We'd do it at least once a year, ideally after the leaves are down. It's $25.",
  },
  {
    q: "How long does a gutter cleaning take?",
    a: "Most one-story homes take 45 minutes to an hour, and two-story homes 60 to 90 minutes. Larger houses take longer. You don't need to be home while we work: as long as we can get to the gutters, you can be out, and the before-and-after photos come to you afterward when conditions allow.",
  },
  {
    q: "When do I pay?",
    a: "After the job. Nothing is charged when you book; we send an invoice once the cleaning is finished. Recurring plans are paid a year at a time, up front: the whole year in one invoice after the first cleaning.",
  },
  {
    q: "What happens if the weather turns?",
    a: "Heavy rain, lightning, ice or high wind and we'll move you to the next open day at no cost. We'll tell you as early as we can.",
  },
  {
    q: "Can I cancel or reschedule?",
    a: "Yes, free with at least 24 hours' notice. Call, text or email. Inside 24 hours a cancellation fee may apply, and we'll tell you what it is before charging anything.",
  },
  {
    q: "Do you have a referral program?",
    a: `Yes. Refer a neighbor from the Refer a neighbor page and Jimmy will get in touch with them: they get $${referralRules.friendDiscount} off a cleaning, and you get $${referralRules.cashReward} cash or $${referralRules.planCredit} off the first year of a recurring plan, paid once we've cleaned their gutters.`,
  },
  {
    q: "What if I'm not happy with a gutter cleaning?",
    a: "Tell us within 48 hours and we'll come back and sort it out at no charge. If a second visit doesn't fix it, we'll talk about a partial or full refund.",
  },
  guardsWhat,
  guardsDo,
];

const byQ = (q: string) => faqs.find((f) => f.q === q)!;

/** The /gutter-cleaning list: the gutter answers from the home list, plus why vacuum. */
export const gutterFaqs: Faq[] = [
  byQ("How much does gutter cleaning cost?"),
  gutterWhyVacuum,
  byQ("What does a standard gutter cleaning include?"),
  byQ("How often should gutters be cleaned?"),
  byQ("What's the rinse, and do I need it?"),
  byQ("Is it safe on a two-story house?"),
  byQ("How long does a gutter cleaning take?"),
];
