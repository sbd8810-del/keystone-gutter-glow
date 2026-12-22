import { stateForZip } from "@/content/area";
import { bookingRules } from "@/content/booking";
import { serviceList } from "@/content/catalog";
import { guardGuarantee, guards, quoteVisit } from "@/content/guards";
import { legalPaths } from "@/content/legalPaths";
import { getPlanFrequency, planRules, windowFrequencies } from "@/content/plans";
import { getPackage } from "@/content/pricing";
import { site } from "@/content/site";
import { windowLabel, windowPolicies } from "@/content/windows";
import { formatLong } from "@/lib/booking/dates";
import { bookingMoney } from "@/lib/booking/money";
import type { BookingRecord, LeadRecord, PlanRecord, PlanVisit } from "@/lib/booking/types";
import { publicUrl } from "@/lib/env";
import type { Notice } from "./notice";

// The emails the server sends. Each comes as HTML and as plain text with the same facts. Tables and
// inline styles, because that's what Outlook and Gmail understand. Everything a customer typed is
// escaped. Colours are the site's own.

const NAVY = "#0d2a4e";
const SKY = "#3bb0ee";
const SKY_INK = "#0a6aa6";
const SKY_PALE = "#e3f3fc";
const FONT = "'Atkinson Hyperlegible',Verdana,Arial,sans-serif";
const HEAD = "'Zilla Slab',Georgia,'Times New Roman',serif";

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** One line, no control characters: safe in a subject. */
const line = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

/**
 * A name as it goes in an email to that address. Anyone can type anything in the form, so a "name" that
 * is really a web address must not become a link in an email from Keystone.
 */
export function safeName(name: string): string {
  const n = line(name).replace(/[<>:/\\@]+/g, " ").replace(/\.(?=\S)/g, ". ").replace(/\s+/g, " ").trim();
  return n.slice(0, 60);
}

type Row = [label: string, value: string | string[] | null | undefined];
type Block =
  | { kind: "p"; text: string }
  | { kind: "rows"; title?: string; rows: Row[] }
  | { kind: "list"; title: string; items: string[] }
  | { kind: "pending"; title: string; text: string[]; rows: Row[] };

const filled = (rows: Row[]) =>
  rows.filter((r): r is [string, string | string[]] => !!r[1] && r[1].length > 0).map(([k, v]): [string, string[]] => [k, Array.isArray(v) ? v : [v]]);

const h2 = (t: string) => `<h2 style="margin:28px 0 8px;font:600 19px/1.3 ${HEAD};color:${NAVY}">${esc(t)}</h2>`;
const p = (t: string) => `<p style="margin:0 0 14px;font:16px/1.55 ${FONT};color:#26333f">${esc(t)}</p>`;
const table = (rows: Row[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${filled(rows)
    .map(
      ([k, v]) =>
        `<tr><td valign="top" width="34%" style="padding:9px 12px 9px 0;border-top:1px solid #cdd4da;font:14px/1.5 ${FONT};color:#4b5a69">${esc(k)}</td>` +
        `<td valign="top" style="padding:9px 0;border-top:1px solid #cdd4da;font:16px/1.5 ${FONT};color:${NAVY}">${v.map(esc).join("<br>")}</td></tr>`,
    )
    .join("")}</table>`;

function blockHtml(b: Block): string {
  if (b.kind === "p") return p(b.text);
  if (b.kind === "rows") return (b.title ? h2(b.title) : "") + table(b.rows);
  if (b.kind === "list") {
    return `${h2(b.title)}<ul style="margin:0 0 8px;padding:0 0 0 20px">${b.items
      .map((i) => `<li style="margin:0 0 7px;font:16px/1.5 ${FONT};color:#26333f">${esc(i)}</li>`)
      .join("")}</ul>`;
  }
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 8px;background:${SKY_PALE}"><tr><td style="padding:18px 20px">` +
    `<h2 style="margin:0 0 8px;font:600 19px/1.3 ${HEAD};color:${NAVY}">${esc(b.title)}</h2>${b.text.map(p).join("")}${table(b.rows)}</td></tr></table>`
  );
}

function blockText(b: Block): string {
  const rows = (r: Row[]) => filled(r).map(([k, v]) => `${k}: ${v.join("\n  ")}`).join("\n");
  if (b.kind === "p") return b.text;
  if (b.kind === "rows") return (b.title ? `${b.title.toUpperCase()}\n` : "") + rows(b.rows);
  if (b.kind === "list") return `${b.title.toUpperCase()}\n${b.items.map((i) => `- ${i}`).join("\n")}`;
  return `${b.title.toUpperCase()}\n${b.text.join("\n")}\n${rows(b.rows)}`;
}

function layout(subject: string, heading: string, preview: string, blocks: Block[]): EmailContent {
  const a = (href: string, t: string) => `<a href="${esc(href)}" style="color:${SKY_INK}">${esc(t)}</a>`;
  const terms = `${publicUrl}${legalPaths.terms}`;
  const privacy = `${publicUrl}${legalPaths.privacy}`;
  const html =
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f3f5f6">` +
    `<div style="display:none;max-height:0;overflow:hidden">${esc(preview)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f6"><tr><td align="center" style="padding:20px 10px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff">` +
    `<tr><td style="background:${NAVY};border-bottom:4px solid ${SKY};padding:18px 24px;font:700 21px/1.2 ${HEAD};color:#ffffff">${esc(site.name)}</td></tr>` +
    `<tr><td style="padding:26px 24px 30px"><h1 style="margin:0 0 14px;font:700 26px/1.2 ${HEAD};color:${NAVY}">${esc(heading)}</h1>${blocks.map(blockHtml).join("")}</td></tr>` +
    `<tr><td style="padding:18px 24px 22px;border-top:1px solid #cdd4da;font:14px/1.6 ${FONT};color:#4b5a69">` +
    `<strong style="color:${NAVY}">${esc(site.legalName)}</strong>, ${esc(site.centerTown)}, Pennsylvania<br>` +
    `Call or text ${a(site.phone.href, site.phone.display)}, or email ${a(`mailto:${site.email}`, site.email)}<br>` +
    `${a(terms, "Terms of Service")} &nbsp; ${a(privacy, "Privacy Policy")}</td></tr>` +
    `</table></td></tr></table></body></html>`;
  const text = [
    heading,
    ...blocks.map(blockText),
    `${site.legalName}, ${site.centerTown}, Pennsylvania\nCall or text ${site.phone.display}, or email ${site.email}\nTerms of Service: ${terms}\nPrivacy Policy: ${privacy}`,
  ].join("\n\n");
  return { subject, html, text };
}

// ------------------------------------------------------------------------------------- customers

const addressOf = (x: { address: { street: string; city: string; zip: string } }) =>
  line(`${x.address.street}, ${x.address.city}, ${stateForZip(x.address.zip)} ${x.address.zip}`);
const firstName = (name: string) => safeName(name).split(" ")[0] || "there";
const windowFrequencyLabel = (id: string | null) => windowFrequencies.find((f) => f.id === (id ?? ""))!.label;

function requirements(windowScope: string | null, gutter: boolean): string[] {
  const out: string[] = [];
  if (windowScope) out.push(windowPolicies.screens);
  if (windowScope === "interior") out.push(windowPolicies.interiorHome);
  if (gutter || windowScope) {
    out.push("Please leave gates unlocked, keep pets inside, and move cars or furniture away from the walls we need to reach.");
  }
  if (gutter && !windowScope) out.push("You don't need to be home, as long as we can reach the gutters.");
  return out;
}

const owner = site.owner.split(" ")[0];
const priceRow = (isGuards: boolean) => (isGuards ? "Custom quote, once your gutters are measured" : "Custom quote, still to come");

/** The part of an email that is only a request: no price, no day. Guards wait for a measuring visit, the rest for a price. */
function pendingBlock(l: LeadRecord): Block {
  const isGuards = l.kind === "guards";
  return {
    kind: "pending",
    title: isGuards ? "Waiting for a quote date, not booked" : "Waiting for a price, not booked",
    text: [
      isGuards
        ? `${serviceList(l.services)}: ${owner} will get back to you ${quoteVisit(l.services.includes("window"))}. No installation is scheduled, and nothing is charged for this part, until you've agreed to a price.`
        : `${serviceList(l.services)} ${l.services.length > 1 ? "need" : "needs"} a custom quote. Nothing is scheduled or charged for ${l.services.length > 1 ? "them" : "it"} until you've agreed to a price.`,
      ...(isGuards ? [guardGuarantee.text, guards.includedCleaning] : []),
    ],
    rows: [
      ["Request", l.ref],
      ["Price", priceRow(isGuards)],
      ["Windows", l.window ? windowLabel(l.window.size, l.window.scope) : null],
      ["Window frequency", l.window ? windowFrequencyLabel(l.windowFrequency) : null],
      ["Quarterly discount", l.windowFrequency ? `${planRules.discountPercent}% off each cleaning, taken off your quote` : null],
    ],
  };
}

export interface BookingEmailInput {
  booking: BookingRecord;
  plan: PlanRecord | null;
  visits: PlanVisit[];
  lead: LeadRecord | null;
  referralOff: number;
  /** "plan": sent when a plan was added to a booking that already had its confirmation */
  occasion?: "booking" | "plan";
}

/** The confirmation for a booking that's really on the schedule. */
export function bookingEmail({ booking: b, plan, visits, lead, referralOff, occasion = "booking" }: BookingEmailInput): EmailContent {
  const pkg = b.packageId ? getPackage(b.packageId) : undefined;
  const m = bookingMoney(b, plan, referralOff);
  const from = b.priceIsEstimate ? "from " : "";
  const day = formatLong(b.date);
  const time =
    bookingRules.scheduleMode === "day-only"
      ? "We don't normally give an exact arrival time. If you need one, reply to this email or call."
      : (bookingRules.slots.find((s) => s.id === b.slotId)?.label ?? b.slotId);
  const gutterPlan = plan?.gutterFrequency ? getPlanFrequency(plan.gutterFrequency) : undefined;
  const each = (id: string | null) => getPlanFrequency(id ?? "")?.perYear;

  const blocks: Block[] = [
    {
      kind: "p",
      text:
        occasion === "plan"
          ? `Hi ${firstName(b.customer.name)}, your recurring plan is set up and starts with the cleaning you booked.`
          : `Hi ${firstName(b.customer.name)}, your ${serviceList(b.services).toLowerCase()} is booked for ${day}. Keep this email for your records.`,
    },
    {
      kind: "rows",
      title: "Your appointment",
      rows: [
        ["Booking", b.ref],
        ["Name", safeName(b.customer.name)],
        ["Services", serviceList(b.services)],
        ["Date", day],
        ["Arrival time", time],
        ["Address", addressOf(b)],
        ["House", pkg ? `${pkg.name}${b.rinse ? ", with a gutter rinse" : ""}` : null],
        ["Windows", b.window ? windowLabel(b.window.size, b.window.scope) : null],
        ["Screens you can't remove", b.window && b.screenNote ? "Your note is with Jimmy." : null],
        ["Gutter frequency", pkg ? (gutterPlan?.label ?? "One-time cleaning") : null],
        ["Window frequency", b.window ? windowFrequencyLabel(plan?.windowFrequency ?? null) : null],
      ],
    },
    {
      kind: "rows",
      title: "Price",
      rows: [
        ["Gutter cleaning", m.gutter !== null ? `${from}$${m.gutter}${referralOff ? `, after your $${referralOff} referral discount` : ""}` : null],
        ["Window cleaning", m.window !== null ? `$${m.window}` : null],
        ["This visit", m.gutter !== null && m.window !== null ? `${from}$${m.visit}` : null],
        [
          "Plan year",
          m.year !== null
            ? [
                ...(m.gutterYear !== null
                  ? [`Gutters: ${each(plan!.gutterFrequency)} cleanings at ${from}$${m.gutterPerVisit}${referralOff ? `, less $${referralOff}` : ""} = ${from}$${m.gutterYear}`]
                  : []),
                ...(m.windowYear !== null ? [`Windows: ${each(plan!.windowFrequency)} cleanings at $${m.window} = $${m.windowYear}`] : []),
              ]
            : null,
        ],
        ["Invoice after this visit", `${from}$${m.invoice}${m.year !== null ? (m.oneTime ? ` (the plan year, plus $${m.oneTime} one-time)` : " (the plan year, paid up front)") : ""}`],
      ],
    },
    {
      kind: "p",
      text: `Nothing has been charged.${b.priceIsEstimate ? " For a bigger house, we confirm the final gutter price with you before the visit." : ""}`,
    },
  ];
  if (plan) {
    blocks.push({
      kind: "rows",
      title: "Your recurring plan",
      rows: [
        ["Plan", plan.ref],
        ["Discount", `${planRules.discountPercent}% off every cleaning on the plan`],
        ["Days reserved for you", visits.map((v) => formatLong(v.date) + `, ${v.date.slice(0, 4)}`)],
        ["Before each visit", `We text or email you ${planRules.noticeHours.join(" and ")} hours ahead.`],
        [
          "Cancelling",
          `The plan renews every year until you cancel. You can cancel any time with no fee: call, text or reply to this email. Payments already made aren't refunded.`,
        ],
        ["Full terms", `${publicUrl}${legalPaths.planTerms}`],
      ],
    });
  }
  blocks.push({ kind: "list", title: "Before we arrive", items: requirements(b.window?.scope ?? null, !!pkg) });
  if (lead) blocks.push(pendingBlock(lead));
  blocks.push({
    kind: "list",
    title: "If something changes",
    items: [
      `You can move or cancel this visit for free with ${site.policies.freeRescheduleHours} hours' notice. Call or text ${site.phone.display}, or reply to this email.`,
      "If the weather isn't safe, we move the visit at no cost.",
    ],
  });
  const what = serviceList(b.services).toLowerCase();
  return occasion === "plan"
    ? layout(`Your recurring plan is set up (${plan?.ref ?? b.ref})`, "Your recurring plan is set up", `Starting ${day}`, blocks)
    : layout(`Booked for ${day}: ${what} (${b.ref})`, "You're booked", `${serviceList(b.services)}, ${day}`, blocks);
}

/** The acknowledgment for a request that isn't a booking: nothing in it may read like an appointment. */
export function requestEmail(l: LeadRecord): EmailContent {
  const pkg = l.packageId ? getPackage(l.packageId) : undefined;
  const isGuards = l.kind === "guards";
  const next = isGuards ? quoteVisit(l.services.includes("window")) : "with a price";
  return layout(
    `We have your quote request (${l.ref})`,
    "We have your quote request",
    `Nothing is booked yet. ${owner} will get back to you ${next}.`,
    [
      {
        kind: "p",
        text: `Hi ${firstName(l.customer.name)}, thanks for asking us about ${serviceList(l.services).toLowerCase()}. This is not a booking: no day is held and nothing is charged. ${owner} will get back to you ${next}, and you decide from there.`,
      },
      ...(isGuards ? [{ kind: "p", text: guardGuarantee.text } as Block] : []),
      {
        kind: "rows",
        title: "What you asked for",
        rows: [
          ["Request", l.ref],
          ["Status", isGuards ? "Waiting for a date for the quote" : "Waiting for a price"],
          ["Name", safeName(l.customer.name)],
          ["Services", serviceList(l.services)],
          ["Address", addressOf(l)],
          ["House", pkg ? `${pkg.name}${l.rinse ? ", with a gutter rinse" : ""}` : null],
          ["Windows", l.window ? windowLabel(l.window.size, l.window.scope) : null],
          ["Window frequency", l.window ? windowFrequencyLabel(l.windowFrequency) : null],
          ["Price", priceRow(isGuards)],
          ["Gutter cleaning", l.knownPriceDollars !== null ? `${pkg?.isFrom ? "from " : ""}$${l.knownPriceDollars} (published price)` : null],
          ["Included", isGuards ? guards.includedCleaning : null],
          ["Quarterly discount", l.windowFrequency ? `${planRules.discountPercent}% off each cleaning, taken off your quote` : null],
        ],
      },
      ...(l.window ? [{ kind: "list", title: "Good to know for the windows", items: requirements(l.window.scope, false).slice(0, l.window.scope === "interior" ? 2 : 1) } as Block] : []),
      { kind: "p", text: `Want to add something? Reply to this email, or call or text ${site.phone.display}.` },
    ],
  );
}

// ------------------------------------------------------------------------------------- Jimmy

/** Jimmy's email, from the same notice FormSubmit would send, so both routes tell him the same things. */
export function noticeEmail(n: Notice): EmailContent & { replyTo?: string } {
  const rows = Object.entries(n.fields)
    .filter(([k]) => !k.startsWith("_"))
    .map(([k, v]): Row => [k === "email" ? "Email" : k, v]);
  const subject = line(n.fields._subject ?? "Website notification");
  return { ...layout(subject, subject, "From the website", [{ kind: "rows", rows }]), replyTo: n.fields._replyto || undefined };
}
