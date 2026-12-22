import { stateForZip } from "@/content/area";
import { channelLabels } from "@/content/attribution";
import { serviceList } from "@/content/catalog";
import { guardGuarantee } from "@/content/guards";
import { windowLabel, windowPolicies } from "@/content/windows";
import type { Attribution } from "@/lib/attribution/classify";
import type { LeadRecord, PlanRecord, PlanVisit } from "@/lib/booking/types";
import { getPlanFrequency, planRules, windowFrequencies } from "@/content/plans";
import { getPackage, totalFor } from "@/content/pricing";
import { referralPaths, referralRewards, referralRules, type ReferralReward } from "@/content/referral";
import { site } from "@/content/site";
import type { BookingRules } from "@/content/booking";
import { formatLong } from "@/lib/booking/dates";
import { bookingMoney } from "@/lib/booking/money";
import type { BookingRecord } from "@/lib/booking/types";
import { formatPhone } from "@/lib/booking/validate";
import { isDemoStorage } from "@/lib/storage";
import { deployEnv } from "@/lib/deploy";
import { publicUrl } from "@/lib/env";
import { checkLink } from "./check";
import type { CleanReferralRequest } from "@/lib/referral/validate";
import { FORMSUBMIT_AJAX, type Notice } from "./notice";

// Writes the FormSubmit notices for Jimmy. Server only: the API routes hand the result to the
// browser, which sends it (lib/notify/notice.ts). No API key, account or domain setup is involved.
//
//   FORMSUBMIT_ENABLED=true   turns notices on. OFF by default, and never on for preview copies
//                             (Vercel previews, or SITE_ENV=preview on another host) or the demo
//                             store, whose bookings aren't real.
//
// Until Jimmy clicks "Activate Form" in FormSubmit's first email, every submission sends him
// another activation email, and FormSubmit holds the notices until he clicks it. The same happens
// once more after a move to a new domain. So only switch this on once he expects that email, and
// activate it straight away (README, "Notifications to Jimmy").
//
// Everything goes to the address published on the site, content/site.ts `email`.

type Env = Record<string, string | undefined>;

export function formSubmitEnabled(env: Env = process.env): boolean {
  if (env.FORMSUBMIT_ENABLED !== "true") return false;
  if (deployEnv(env) === "preview") return false;
  return !isDemoStorage(env);
}

/**
 * /notify-test sends Jimmy a test email. It's off unless NOTIFY_TEST_ENABLED=true, so a stranger
 * can't use it to fill his inbox. Turn it on in Vercel when you want to test, then off again.
 */
export function notifyTestEnabled(env: Env = process.env): boolean {
  return env.NOTIFY_TEST_ENABLED === "true";
}

export function formSubmitEndpoint(): string {
  return `${FORMSUBMIT_AJAX}${site.email}`;
}

/** FormSubmit settings shared by every notice. */
function settings(subject: string, customerEmail?: string): Record<string, string> {
  return {
    _subject: subject,
    // Reply goes straight to the customer, when there's an email to reply to.
    ...(customerEmail ? { _replyto: customerEmail } : {}),
    _template: "table",
    // AJAX submissions can't show FormSubmit's reCAPTCHA. Our own checks run first (see README).
    _captcha: "false",
    // FormSubmit's honeypot. Always empty from us; anything that fills it gets silently dropped.
    _honey: "",
  };
}

function compact(fields: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(fields).filter((e): e is [string, string] => !!e[1]));
}

/** One line for Jimmy on how they found the site. Internal: only ever in his email. */
export function sourceLine(a: Attribution | null | undefined): string | undefined {
  if (!a) return undefined;
  const where = a.first?.ref || a.last?.ref;
  return `${channelLabels[a.channel]}${where ? ` (${where})` : ""}`;
}

/** The notice for a booking the database has accepted. */
export function bookingNotice(
  b: BookingRecord,
  rules: BookingRules,
  extra: {
    plan?: PlanRecord | null;
    /** The plan's later visits, already reserved, and the dates near which no day was open */
    visits?: PlanVisit[];
    missing?: string[];
    /** The quote request sent with the booking */
    lead?: LeadRecord | null;
    notes?: string;
    referral?: { by: string; off: number; code: string; reward: ReferralReward };
  } = {},
): Notice {
  const pkg = b.packageId ? getPackage(b.packageId) : undefined;
  const from = b.priceIsEstimate ? "Starting at " : "";
  const regular = pkg ? totalFor(pkg, b.rinse) : null;
  // The saved price is the visit's, after any referral discount. The gutter part is what's left
  // once the windows are taken off.
  const off = extra.referral?.off ?? 0;
  const m = bookingMoney(b, extra.plan ?? null, off);
  const windowDollars = m.window ?? 0;
  const gutterDollars = m.gutter ?? 0;
  const perCleaning = m.gutterPerVisit ?? 0;
  const gutterPlan = extra.plan?.gutterFrequency ? getPlanFrequency(extra.plan.gutterFrequency) : undefined;
  const windowPlan = extra.plan?.windowFrequency ? getPlanFrequency(extra.plan.windowFrequency) : undefined;
  const l = extra.lead;
  const when =
    rules.scheduleMode === "day-only"
      ? formatLong(b.date)
      : `${formatLong(b.date)}, ${rules.slots.find((s) => s.id === b.slotId)?.label ?? b.slotId}`;
  return {
    endpoint: formSubmitEndpoint(),
    fields: {
      ...settings(`New booking ${b.ref}: ${serviceList(b.services)}, ${when}${l ? ` + quote request ${l.ref}` : ""}`, b.customer.email),
      ...compact({
        Booking: `${b.ref} (saved in the booking database)`,
        "Check it's real": checkLink("booking", b.ref),
        Services: serviceList(b.services),
        "ALSO NEEDS A QUOTE": l
          ? `${serviceList(l.services)} (request ${l.ref}, saved in the leads table). Not booked, and no price was shown.` +
            (l.window ? ` Windows: ${windowLabel(l.window.size, l.window.scope)}, ${windowFrequencyLabel(l.windowFrequency)}.` : "") +
            (l.kind === "guards" ? " Get back to them to set up a date to measure the gutters and give the quote. A full vacuum gutter cleaning is included with the installation." : "")
          : undefined,
        "Reply about the quote by": l?.respondBy ? `${formatDeadline(l.respondBy, rules.timeZone)}. The site promises: "${guardGuarantee.text}"` : undefined,
        When: when,
        Address: `${b.address.street}, ${b.address.city}, ${stateForZip(b.address.zip)} ${b.address.zip}`,
        House: pkg ? `${pkg.name}${b.rinse ? ", with a rinse" : ""}` : undefined,
        Windows: b.window ? `${windowLabel(b.window.size, b.window.scope)}, $${b.window.priceDollars}` : undefined,
        "Home during the visit": b.window?.scope === "interior" ? windowPolicies.interiorHome : undefined,
        Screens: b.window || l?.window ? (b.screenNote ? `Can't remove some screens: ${b.screenNote}` : "Asked to remove all screens before we arrive.") : undefined,
        "Visit total":
          b.window && pkg
            ? `${from}$${b.priceDollars} (gutters ${from.toLowerCase()}$${gutterDollars} + windows $${windowDollars})${extra.plan ? "" : ", invoiced after the job"}`
            : undefined,
        "Window price": windowPlan
          ? `$${windowDollars} a cleaning (plan price, ${planRules.discountPercent}% off). Year total $${m.windowYear}, invoiced up front after this first cleaning`
          : undefined,
        [b.window && pkg ? "Gutter price" : "Price"]: !pkg
          ? windowPlan ? undefined : `$${b.priceDollars}, invoiced after the job`
          : gutterPlan
          ? `${from}$${perCleaning} a cleaning (plan price, ${planRules.discountPercent}% off${regular !== null ? ` $${regular}` : ""}). ` +
            `Year total ${from.toLowerCase()}$${m.gutterYear}, invoiced up front after this first cleaning` +
            (off ? `, after the $${off} referral discount` : "")
          : off
            ? `${from}$${gutterDollars} after the $${off} referral discount (regular ${from.toLowerCase()}$${perCleaning}), invoiced after the job`
            : `${from}$${gutterDollars}, invoiced after the job`,
        "Invoice after this visit": extra.plan
          ? `${from}$${m.invoice}${m.oneTime ? ` (plan year ${from.toLowerCase()}$${m.year} + $${m.oneTime} one-time)` : " (the plan year)"}`
          : undefined,
        Referral: extra.referral
          ? `Referred by ${extra.referral.by} (code ${extra.referral.code}): $${off} off this cleaning. ` +
            `${extra.referral.by} chose ${referralRewards[extra.referral.reward].label}, due once this house is fully cleaned.`
          : undefined,
        "Recurring plan": extra.plan
          ? `${[gutterPlan ? `Gutters: ${gutterPlan.label}` : "", windowPlan ? `Windows: ${windowPlan.label}` : ""].filter(Boolean).join(". ")}. Plan ${extra.plan.ref}. Agreed to the Recurring Plan Terms (version ${planRules.termsVersion}): ${planRules.discountPercent}% off every cleaning, the year paid up front after the first cleaning, renews yearly until cancelled, no fee to cancel, no refunds of payments already made.`
          : undefined,
        "Visits reserved": extra.visits?.length ? `${extra.visits.map((v) => `${formatLong(v.date)}, ${v.date.slice(0, 4)}`).join("; ")}. They're in the bookings table and count toward each day's limit.` : undefined,
        "Visits to place by hand": extra.missing?.length
          ? `No open day within two weeks of ${extra.missing.map((d) => `${formatLong(d)}, ${d.slice(0, 4)}`).join("; ")}. The site tries again every day.`
          : undefined,
        Name: b.customer.name,
        Phone: formatPhone(b.customer.phone),
        // Lower-case "email" is the field FormSubmit reads for Reply-To.
        email: b.customer.email,
        "Additional information": extra.notes,
        "Found the site through": sourceLine(b.attribution),
      }),
    },
  };
}

const windowFrequencyLabel = (id: string | null) => windowFrequencies.find((f) => f.id === (id ?? ""))!.label.toLowerCase();

/** "Sunday, December 21 at 6:14 PM", in the business time zone */
export function formatDeadline(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** The notice for a quote or gutter guard request the database has saved. */
export function leadNotice(l: LeadRecord, timeZone: string): Notice {
  const isGuards = l.kind === "guards";
  const pkg = l.packageId ? getPackage(l.packageId) : undefined;
  const others = l.services.filter((s) => s !== "guards" && !(s === "window" && l.window));
  const title = isGuards ? (l.window ? "Gutter guard and window quote request" : "Gutter guard quote request") : "Window cleaning quote request";
  return {
    endpoint: formSubmitEndpoint(),
    fields: {
      ...settings(`${title} ${l.ref}: ${l.address.city}`, l.customer.email),
      ...compact({
        Request: `${l.ref} (saved in the requests table). ${isGuards ? "Get back to them to set up a date to measure the gutters and give the quote. A full vacuum gutter cleaning is included with the installation." : "No price was shown for the windows. Call them with a quote."}`,
        "Check it's real": checkLink("request", l.ref),
        "Reply by": l.respondBy ? `${formatDeadline(l.respondBy, timeZone)}. The site promises: "${guardGuarantee.text}"` : undefined,
        Services: serviceList(l.services),
        "Also interested in": isGuards && others.length ? serviceList(others) : undefined,
        Windows: l.window ? `${windowLabel(l.window.size, l.window.scope)}, ${windowFrequencyLabel(l.windowFrequency)}${l.windowFrequency ? ` (${planRules.discountPercent}% off each cleaning)` : ""}` : undefined,
        "Home during the visit": l.window?.scope === "interior" ? windowPolicies.interiorHome : undefined,
        Screens: l.window ? (l.screenNote ? `Can't remove some screens: ${l.screenNote}` : "Told to remove all screens before the visit.") : undefined,
        House: pkg ? `${pkg.name}${l.rinse ? ", with a rinse" : ""}` : undefined,
        "Known prices":
          l.knownPriceDollars !== null
            ? `Gutter cleaning ${pkg?.isFrom ? "from " : ""}$${l.knownPriceDollars} (published price). The window part needs your quote.`
            : undefined,
        Address: `${l.address.street}, ${l.address.city}, ${stateForZip(l.address.zip)} ${l.address.zip}`,
        Name: l.customer.name,
        Phone: formatPhone(l.customer.phone),
        email: l.customer.email,
        "Additional information": l.notes || undefined,
        "Found the site through": sourceLine(l.attribution),
      }),
    },
  };
}

export interface PlanNoticeInput {
  /** Set when the plan was added to a booking: what changed on it */
  booking?: { ref: string; date: string; priceBefore: number; priceNow: number; firstYear: number | null; estimate: boolean };
  frequency: string;
  /** The plan's reserved visits, when it was added to a booking */
  visits?: PlanVisit[];
  missing?: string[];
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  zip: string;
  notes?: string;
}

/** The notice for a recurring-plan request. The email is the only record of it. */
export function planRequestNotice(r: PlanNoticeInput): Notice {
  return {
    endpoint: formSubmitEndpoint(),
    fields: {
      ...settings(
        r.booking ? `Recurring plan added to booking ${r.booking.ref}: ${r.frequency}, ${r.city}` : `Recurring plan request: ${r.frequency}, ${r.city}`,
        r.email,
      ),
      ...compact({
        Request: `Recurring plan, ${planRules.discountPercent}% off every cleaning. Agreed to the Recurring Plan Terms (version ${planRules.termsVersion}). ${r.visits?.length ? "" : " Confirm the dates with the customer."}`,
        "Visits reserved": r.visits?.length ? r.visits.map((v) => `${formatLong(v.date)}, ${v.date.slice(0, 4)}`).join("; ") : undefined,
        "Visits to place by hand": r.missing?.length ? `No open day near ${r.missing.map((d) => `${formatLong(d)}, ${d.slice(0, 4)}`).join("; ")}.` : undefined,
        Booking: r.booking
          ? `${r.booking.ref}, ${formatLong(r.booking.date)}: the plan starts with this cleaning. Its price is now ${r.booking.estimate ? "from " : ""}$${r.booking.priceNow} (was $${r.booking.priceBefore}), already changed in the booking database.` +
            (r.booking.firstYear !== null ? ` The year, ${r.booking.estimate ? "from " : ""}$${r.booking.firstYear}, is invoiced up front after this cleaning.` : "")
          : undefined,
        "Check it's real": r.booking ? checkLink("booking", r.booking.ref) : undefined,
        "How often": r.frequency,
        Address: `${r.street}, ${r.city}, ${stateForZip(r.zip)} ${r.zip}`,
        Name: r.name,
        Phone: formatPhone(r.phone),
        email: r.email,
        "Additional information": r.notes,
      }),
    },
  };
}

/** The friend's personal booking page, on the live site's address. */
export function referralLink(code: string): string {
  return `${publicUrl}${referralPaths.friend}/${code}`;
}

/** The notice for a referral from /refer. The referral itself is saved in the database, with its code. */
export function referralNotice(r: CleanReferralRequest, code: string): Notice {
  const first = r.friendName.split(/\s+/)[0];
  const reward =
    r.reward === "plan"
      ? `${referralRewards.plan.label} for ${r.name}. Call them to set it up.`
      : `${referralRewards.cash.label} for ${r.name}.`;
  return {
    endpoint: formSubmitEndpoint(),
    fields: {
      ...settings(`New referral: ${r.friendName}, from ${r.name}`, r.email || undefined),
      ...compact({
        Referral: `${r.name} referred ${r.friendName}. Get in touch with ${first} and send them their personal link, which takes $${referralRules.friendDiscount} off one cleaning: ${referralLink(code)}`,
        Code: `${code} (works for one booking; the referrals table in Supabase shows when it's used)`,
        "Check it's real": checkLink("referral", code),
        "Thank-you": `${reward} Only once ${first} has booked and their house is fully cleaned.`,
        "Referred by": r.name,
        "Their phone": formatPhone(r.phone),
        email: r.email || undefined,
        "Friend's name": r.friendName,
        "Friend's phone": r.friendPhone ? formatPhone(r.friendPhone) : undefined,
        "Friend's email": r.friendEmail || undefined,
        "Friend's town": r.friendTown || undefined,
        "Additional information": r.notes || undefined,
      }),
    },
  };
}

/** The message sent from /notify-test, to activate FormSubmit and check it still works. */
export function testNotice(sentAt: string): Notice {
  return {
    endpoint: formSubmitEndpoint(),
    fields: {
      _subject: "Test: Keystone Gutter Glow website notifications",
      _template: "table",
      _captcha: "false",
      _honey: "",
      Test: "This is a test from the Keystone Gutter Glow website. Bookings and recurring-plan requests will arrive like this.",
      Sent: sentAt,
    },
  };
}
