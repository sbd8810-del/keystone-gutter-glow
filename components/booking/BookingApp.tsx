"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { BOOK_EVENT, type BookIntent } from "@/components/BookLink";
import { ServiceMark } from "@/components/ServiceMark";
import { Field } from "@/components/forms/Field";
import { PlanAgreement } from "@/components/plan/PlanAgreement";
import { House } from "@/components/pricing/Houses";
import { RequestDone, type RequestDelivery } from "@/components/requests/RequestDone";
import { submitRequest, type SavedRequest } from "@/components/requests/api";
import { areaPlaces } from "@/content/area";
import { additionalInfo, bookingRules } from "@/content/booking";
import { parseServiceParam, serviceIds, serviceList, type BookableService, type ServiceId } from "@/content/catalog";
import { guardGuarantee, guards, quoteVisit } from "@/content/guards";
import { legalPaths } from "@/content/legalPaths";
import {
  getPlanFrequency,
  planFrequencies,
  planPrice,
  planRules,
  planSaving,
  recommendedPlan,
  recommendedWhy,
  windowFrequencies,
  type WindowFrequencyId,
} from "@/content/plans";
import { getPackage, packages, rinse, type PackageId } from "@/content/pricing";
import { quoteFor, windowQuoteFor } from "@/content/quote";
import { site } from "@/content/site";
import {
  getWindowScope,
  getWindowSize,
  interior,
  windowPolicies,
  windowPrice,
  windowScopes,
  windowSizes,
  type WindowScopeId,
  type WindowSizeId,
} from "@/content/windows";
import { attributionForSubmit } from "@/lib/attribution/capture";
import { addDays, addMonths, formatLong, formatShort, monthStart } from "@/lib/booking/dates";
import { bookingMoney } from "@/lib/booking/money";
import type { DayDetail, DaySummary } from "@/lib/booking/types";
import { formatPhone, PLAN_TERMS_ERROR, validateContact, type FieldErrors } from "@/lib/booking/validate";
import { finishDelivery, sendNotice, type Notice } from "@/lib/notify/notice";
import { fetchDay, fetchRange, submitBooking, type Meta } from "./api";
import styles from "./Booking.module.css";
import { Calendar } from "./Calendar";
import { CONFIRMED_PATH, deliveryAfter, saveConfirmation, serverDelivery } from "./confirmation";
import { DemoNote } from "./Done";
import { Trap } from "@/components/forms/Trap";

// The booking form: any combination of gutter cleaning, window cleaning and gutter guards, with a running
// summary beside it. Each service is either booked on a day or sent to Jimmy for a price:
//   booked   gutter cleaning, and window cleaning with a set price. Both go on the same visit.
//   quoted   gutter guards always, and windows without a set price (a large home, or interior while its
//            price isn't confirmed). No day, no price, nothing booked.
// With some of each, one submission books the visit and files the quote request with it, and the form,
// the confirmation and the emails keep the two apart. With only quotes, there's no day to pick at all.

type StepId = "service" | "home" | "day" | "contact" | "review";
const dayOnly = bookingRules.scheduleMode === "day-only";

interface Draft {
  services: ServiceId[];
  packageId: PackageId | null;
  rinse: boolean;
  /** "" means just this once */
  plan: string;
  windowSize: WindowSizeId | null;
  windowScope: WindowScopeId | null;
  /** "" means one time */
  windowPlan: "" | WindowFrequencyId;
  screenNote: string;
  date: string | null;
  slotId: string | null;
  street: string;
  city: string;
  zip: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  company: string;
  /** Agreed to the Recurring Plan Terms. Cleared whenever the plan, house, rinse or services change. */
  planTerms: boolean;
}

const EMPTY: Draft = {
  services: [],
  packageId: null,
  rinse: false,
  plan: "",
  windowSize: null,
  windowScope: null,
  windowPlan: "",
  screenNote: "",
  date: null,
  slotId: null,
  street: "",
  city: "",
  zip: "",
  name: "",
  phone: "",
  email: "",
  notes: "",
  company: "",
  planTerms: false,
};

const slotLabel = (id: string | null) => bookingRules.slots.find((s) => s.id === id)?.label ?? "";

const CHOICES: Array<{ id: ServiceId; name: string; line: string }> = [
  { id: "gutter", name: "Gutter cleaning", line: "Vacuumed out, downspouts flushed. Book a day." },
  { id: "window", name: "Window cleaning", line: "By hand, mop and squeegee. Book a day, or a quote for large homes." },
  { id: "guards", name: "Gutter guard installation", line: "Comes with a free full gutter cleaning. We set up a date to measure and quote." },
];

/** A friend's personal referral, checked by the server when /referred/<code> loads */
export interface ReferralLink {
  code: string;
  referrerName: string;
}

/**
 * With `referral` it's the referral page's version (/referred/<code>): a gutter cleaning with $30
 * off. The code goes with the booking; the server checks it again and the database uses it up.
 */
export function BookingApp({ referral, page }: { referral?: ReferralLink; page?: boolean }) {
  // On /booking the section title is the h1, so everything below it moves up a level.
  const StepTitle = page ? "h2" : "h3";
  const router = useRouter();
  const uid = useId();
  const [step, setStep] = useState<StepId>(referral ? "home" : "service");
  const [draft, setDraft] = useState<Draft>(referral ? { ...EMPTY, services: ["gutter"] } : EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [planPicked, setPlanPicked] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmittingState] = useState(false);
  // The state only changes on the next render, so a second click in the same instant checks this instead.
  const inFlight = useRef(false);
  const setSubmitting = (on: boolean) => {
    inFlight.current = on;
    setSubmittingState(on);
  };
  const [submitStage, setSubmitStage] = useState<"saving" | "notifying" | "opening">("saving");
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [requestDone, setRequestDone] = useState<{ request: SavedRequest; delivery: RequestDelivery; notice: Notice | null } | null>(null);

  const [meta, setMeta] = useState<Meta | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [monthDays, setMonthDays] = useState<Map<string, DaySummary> | null>(null);
  const [day, setDay] = useState<DayDetail | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  // One key per attempt, so a retried request can't create a second booking or request. Change
  // anything and the next try gets a new key.
  const attemptKey = useRef<{ key: string; fingerprint: string } | null>(null);
  const seekOpenMonth = useRef(true);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const timesRef = useRef<HTMLFieldSetElement>(null);
  const focusOnStep = useRef(false);

  // ---------------------------------------------------------------- what's chosen, and what it costs

  const gutterOn = draft.services.includes("gutter");
  const windowOn = draft.services.includes("window");
  const guardsOn = draft.services.includes("guards");
  const pkg = gutterOn && draft.packageId ? getPackage(draft.packageId) : undefined;
  const plan = gutterOn ? getPlanFrequency(draft.plan) : undefined;
  const q = pkg ? quoteFor(pkg, draft.rinse, plan?.id ?? "", !!referral) : null;
  const wSize = windowOn && draft.windowSize ? getWindowSize(draft.windowSize) : undefined;
  const wScope = windowOn && draft.windowScope ? getWindowScope(draft.windowScope) : undefined;
  const wRegular = wSize && wScope ? windowPrice(wSize.id, wScope.id) : null;
  /** The windows can't be priced, so they're quoted rather than booked. */
  const windowQuoted = !!(wSize && wScope && wRegular === null);
  const windowPlan = windowOn ? getPlanFrequency(draft.windowPlan) : undefined;
  const wq = wRegular !== null ? windowQuoteFor(wRegular, windowPlan?.id) : null;
  const wPrice = wq?.perCleaning ?? null;
  /** What gets booked on a day, and what goes to Jimmy for a price */
  const services: BookableService[] = [...(gutterOn ? (["gutter"] as const) : []), ...(windowOn && !windowQuoted ? (["window"] as const) : [])];
  const quoteServices: ServiceId[] = [...(windowQuoted ? (["window"] as const) : []), ...(guardsOn ? (["guards"] as const) : [])];
  /** Nothing to book: the whole thing is a quote request */
  const quoteMode = quoteServices.length > 0 && !services.length;
  /** A booking with a quote request beside it */
  const mixed = quoteServices.length > 0 && services.length > 0;
  const gutterPart = gutterOn ? (q ? q.thisCleaning : null) : 0;
  const windowPart = services.includes("window") ? wPrice : 0;
  const total = !services.length || gutterPart === null || windowPart === null ? null : gutterPart + windowPart;
  const regular = q?.regular ?? null;
  /** A plan on something being booked: its terms have to be agreed to */
  const bookedWindowPlan = services.includes("window") ? windowPlan : undefined;
  const onPlan = !!(plan || bookedWindowPlan);
  const money =
    total !== null
      ? bookingMoney(
          { priceDollars: total, packageId: pkg?.id ?? null, window: services.includes("window") && wPrice !== null ? { priceDollars: wPrice } : null },
          onPlan ? { gutterFrequency: plan?.id ?? null, windowFrequency: bookedWindowPlan ? "3-months" : null } : null,
          q?.referralOff ?? 0,
        )
      : null;
  const off = q?.referralOff ?? 0;
  const from = pkg?.needsQuote ? "from " : "";
  const interiorOn = wScope?.id === "interior";
  /** What a size card shows: the exterior price, or "Custom quote" where the chosen side has none. */
  const sizePrice = (id: WindowSizeId) => windowPrice(id, interiorOn ? "interior" : "exterior");
  /** Something about the house to ask: everything except gutter guards on their own */
  const askHome = !draft.services.length || gutterOn || windowOn;

  const steps: StepId[] = [...(referral ? [] : (["service"] as StepId[])), ...(askHome ? (["home"] as StepId[]) : []), ...(quoteMode ? [] : (["day"] as StepId[])), "contact", "review"];
  const stepIndex = Math.max(0, steps.indexOf(step));
  const stepNames: Record<StepId, string> = {
    service: "Service",
    home: "Your home",
    day: "Day",
    contact: "Address & contact",
    review: quoteMode ? "Check & send" : "Check & book",
  };

  // Editing a field clears its error, so a fixed field stops showing red straight away.
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    const resetsTerms = key === "plan" || key === "packageId" || key === "rinse" || key === "services" || key === "windowPlan" || key === "windowSize" || key === "windowScope";
    setDraft((d) => ({ ...d, [key]: value, ...(resetsTerms && d[key] !== value ? { planTerms: false } : {}) }));
    setErrors((e) => {
      const k = key as keyof FieldErrors;
      if (!e[k]) return e;
      const next = { ...e };
      delete next[k];
      return next;
    });
  };

  const toggleService = (id: ServiceId, on: boolean) =>
    set("services", serviceIds.filter((s) => (s === id ? on : draft.services.includes(s))));

  const go = useCallback((next: StepId) => {
    setBanner(null);
    focusOnStep.current = true;
    setStep(next);
  }, []);

  // A step that drops out (the day, once windows go to a quote) sends the form to the next one.
  useEffect(() => {
    if (!steps.includes(step)) setStep(steps[Math.min(stepIndex, steps.length - 1)] ?? "contact");
  }, [step, steps, stepIndex]);

  // After a step change, bring the new step's heading on screen (if it isn't) and focus it.
  useEffect(() => {
    if (!focusOnStep.current) return;
    focusOnStep.current = false;
    const el = headingRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight * 0.55) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    }
    el.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (step === "review" && !quoteMode) router.prefetch(CONFIRMED_PATH);
  }, [step, quoteMode, router]);

  // ---- Preselection: links elsewhere on the page, and /booking?service=… ----
  const applyIntent = useCallback(
    (intent: BookIntent) => {
      if (referral) {
        setDraft((d) => ({ ...d, packageId: intent.packageId ?? d.packageId, date: intent.date ?? d.date }));
        if (intent.packageId || intent.date) go("home");
        return;
      }
      setDraft((d) => {
        // A link for a service selects that service. A house, a plan or a window size adds its service to
        // whatever is already picked.
        const asked: ServiceId[] = intent.service ? parseServiceParam(String(intent.service)) : [...d.services];
        if (intent.packageId || intent.plan) asked.push("gutter");
        if (intent.windowSize || intent.windowPlan) asked.push("window");
        return {
          ...d,
          services: serviceIds.filter((s) => asked.includes(s)),
          packageId: intent.packageId ?? d.packageId,
          windowSize: intent.windowSize ?? d.windowSize,
          date: intent.date ?? d.date,
          slotId: intent.date ? (intent.slotId ?? null) : d.slotId,
          plan: intent.plan ?? d.plan,
          windowPlan: intent.windowPlan ?? d.windowPlan,
          planTerms: false,
        };
      });
      if (intent.date) setMonth(monthStart(intent.date));
      if (intent.plan) setPlanPicked(true);
      setRequestDone(null);
      // Sam's rule: a link can preselect anything, but booking starts where the choices are visible.
      const picked = intent.service ? parseServiceParam(String(intent.service)) : [];
      const hasHome = intent.packageId || intent.plan || intent.windowSize || intent.windowPlan || picked.some((s) => s !== "guards");
      go(hasHome ? "home" : "service");
    },
    [go, referral],
  );

  useEffect(() => {
    const onIntent = (e: Event) => applyIntent((e as CustomEvent<BookIntent>).detail ?? {});
    window.addEventListener(BOOK_EVENT, onIntent);
    return () => window.removeEventListener(BOOK_EVENT, onIntent);
  }, [applyIntent]);

  useEffect(() => {
    if (referral) return;
    const p = new URLSearchParams(window.location.search);
    const service = parseServiceParam(p.get("service"));
    const pk = p.get("package");
    const ws = p.get("windows");
    const intent: BookIntent = {
      service: service.length ? service : undefined,
      packageId: pk && getPackage(pk) ? (pk as PackageId) : undefined,
      windowSize: ws && getWindowSize(ws) ? (ws as WindowSizeId) : undefined,
    };
    if (intent.service || intent.packageId || intent.windowSize) {
      applyIntent(intent);
      focusOnStep.current = false;
    }
  }, [applyIntent, referral]);

  // ---- Availability: month view ----
  useEffect(() => {
    if (step !== "day") return;
    const ctrl = new AbortController();
    const load = async () => {
      try {
        setLoadError(false);
        let m = month;
        if (!m) {
          const first = await fetchRange(todayGuess(), todayGuess(), ctrl.signal);
          setMeta(first.meta);
          m = monthStart(draft.date ?? addDays(first.meta.today, first.meta.minLeadDays));
          setMonth(m);
          return;
        }
        setMonthDays(null);
        const last = addDays(addMonths(m, 1), -1);
        const res = await fetchRange(m, last, ctrl.signal);
        setMeta(res.meta);
        const horizonMonth = monthStart(addDays(res.meta.today, res.meta.horizonDays));
        if (seekOpenMonth.current && !draft.date && m < horizonMonth && !res.days.some((d) => d.status === "open")) {
          setMonth(addMonths(m, 1));
          return;
        }
        seekOpenMonth.current = false;
        setMonthDays(new Map(res.days.map((d) => [d.date, d])));
      } catch (err) {
        if ((err as Error).name !== "AbortError") setLoadError(true);
      }
    };
    load();
    return () => ctrl.abort();
  }, [step, month, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadDay = useCallback(async (date: string, signal?: AbortSignal) => {
    setDayLoading(true);
    try {
      const res = await fetchDay(date, signal);
      setDay(res.day);
      setLoadError(false);
      setDraft((d) => {
        if (d.date !== date || !d.slotId) return d;
        const still = res.day.slots.find((s) => s.id === d.slotId)?.state === "open";
        return still ? d : { ...d, slotId: null };
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError") setLoadError(true);
    } finally {
      if (!signal?.aborted) setDayLoading(false);
    }
  }, []);

  useEffect(() => {
    if (step !== "day" || !draft.date) return;
    const ctrl = new AbortController();
    loadDay(draft.date, ctrl.signal);
    return () => ctrl.abort();
  }, [step, draft.date, loadDay, retry]);

  const cardPrice = (p: (typeof packages)[number]) => {
    const pq = quoteFor(p, false, draft.plan, !!referral);
    return plan ? pq.perCleaning : pq.thisCleaning;
  };

  // ---------------------------------------------------------------- moving through the steps

  const focusFirst = (errs: FieldErrors) => {
    const first = Object.keys(errs)[0];
    if (first) requestAnimationFrame(() => document.getElementById(`${uid}-${first}`)?.focus());
  };

  function next() {
    setBanner(null);
    const after = steps[stepIndex + 1];
    if (step === "service") {
      if (!draft.services.length) {
        setErrors({ services: "Pick at least one service." });
        focusFirst({ services: "x" } as FieldErrors);
        return;
      }
      setErrors({});
      if (after) go(after);
    } else if (step === "home") {
      const errs: FieldErrors = {};
      if (gutterOn && !draft.packageId) errs.packageId = "Pick the house type that fits best.";
      if (windowOn && !draft.windowSize) errs.windowSize = "Pick the size of the home.";
      if (windowOn && !draft.windowScope) errs.windowScope = "Pick exterior only, or interior.";
      setErrors(errs);
      if (Object.keys(errs).length) return focusFirst(errs);
      if (after) go(after);
    } else if (step === "day") {
      if (!draft.date || (!dayOnly && !draft.slotId)) {
        setErrors({ slotId: !draft.date ? "Pick a day first." : "Pick a start time." });
        return;
      }
      if (dayOnly && day?.date === draft.date && day.status !== "open") {
        setErrors({ slotId: "That day just filled up. Pick another." });
        return;
      }
      setErrors({});
      go("contact");
    } else if (step === "contact") {
      const errs = validateContact(draft);
      setErrors(errs);
      if (Object.keys(errs).length) return focusFirst(errs);
      go("review");
    }
  }

  const stepForErrors = (keys: string[]): StepId => {
    if (keys.includes("services")) return referral ? "home" : "service";
    if (keys.some((k) => k === "packageId" || k === "windowSize" || k === "windowScope")) return "home";
    if (keys.some((k) => k === "date" || k === "slotId")) return quoteMode ? "contact" : "day";
    return "contact";
  };

  const contactFields = () => ({
    name: draft.name,
    email: draft.email,
    phone: draft.phone,
    street: draft.street,
    city: draft.city,
    zip: draft.zip,
    notes: draft.notes,
    company: draft.company,
  });

  async function sendQuote() {
    setSubmitting(true);
    setSubmitStage("saving");
    const body = {
      kind: guardsOn ? "guards" : "quote",
      services: quoteServices,
      windowSize: windowOn ? draft.windowSize : undefined,
      windowScope: windowOn ? draft.windowScope : undefined,
      windowPlanId: windowOn ? draft.windowPlan : "",
      screenNote: windowOn ? draft.screenNote : "",
      ...contactFields(),
    };
    const fingerprint = JSON.stringify(body);
    if (attemptKey.current?.fingerprint !== fingerprint) attemptKey.current = { key: crypto.randomUUID(), fingerprint };
    const result = await submitRequest({ ...body, idempotencyKey: attemptKey.current.key, attribution: attributionForSubmit() });
    if (result.kind === "ok") {
      if (result.notice) setSubmitStage("notifying");
      const delivery: RequestDelivery = await finishDelivery(result.owner, result.notice);
      attemptKey.current = null;
      setSubmitting(false);
      setRequestDone({ request: result.request, delivery, notice: result.notice });
      return;
    }
    setSubmitting(false);
    if (result.kind === "invalid") {
      attemptKey.current = null;
      setErrors(result.errors as FieldErrors);
      go(stepForErrors(Object.keys(result.errors)));
      setBanner("A couple of details need another look.");
      return;
    }
    setBanner(`${result.message} You can also call or text ${site.phone.display}.`);
  }

  async function submit() {
    if (submitting || inFlight.current) return;
    if (quoteMode) return sendQuote();
    if (!services.length || !draft.date || (!dayOnly && !draft.slotId)) return;
    if (onPlan && !draft.planTerms) {
      setErrors((e) => ({ ...e, planTerms: PLAN_TERMS_ERROR }));
      document.getElementById(`${uid}-planterms`)?.focus();
      return;
    }
    setSubmitting(true);
    setSubmitStage("saving");
    setBanner(null);
    const request = {
      services,
      packageId: gutterOn ? draft.packageId : undefined,
      rinse: gutterOn && draft.rinse,
      planFrequencyId: gutterOn ? draft.plan : "",
      windowPlanId: windowOn ? draft.windowPlan : "",
      planTerms: onPlan ? draft.planTerms : false,
      quoteServices,
      windowSize: windowOn ? draft.windowSize : undefined,
      windowScope: windowOn ? draft.windowScope : undefined,
      screenNote: windowOn ? draft.screenNote : "",
      date: draft.date,
      slotId: draft.slotId ?? "",
      ...contactFields(),
      referralCode: referral?.code,
    };
    const fingerprint = JSON.stringify(request);
    if (attemptKey.current?.fingerprint !== fingerprint) attemptKey.current = { key: crypto.randomUUID(), fingerprint };
    const result = await submitBooking({ idempotencyKey: attemptKey.current.key, ...request, attribution: attributionForSubmit() });

    if (result.kind === "ok") {
      attemptKey.current = null;
      let delivery = serverDelivery(result.owner);
      if (result.notice) {
        setSubmitStage("notifying");
        const sent = await sendNotice(result.notice);
        delivery = deliveryAfter(sent, result.notice);
      }
      setSubmitStage("opening");
      saveConfirmation({ booking: result.booking, delivery, name: draft.name, phone: draft.phone });
      router.push(CONFIRMED_PATH);
      return;
    }
    setSubmitting(false);
    if (result.kind !== "error") attemptKey.current = null;
    if (result.kind === "conflict") {
      setDay(result.day);
      setMonthDays((m) => {
        if (!m) return m;
        const copy = new Map(m);
        const { slots: _s, ...summary } = result.day;
        copy.set(result.day.date, summary);
        return copy;
      });
      setDraft((d) => ({ ...d, slotId: null, date: result.code === "slot_taken" ? d.date : null }));
      go("day");
      setBanner(result.message);
      return;
    }
    if (result.kind === "invalid") {
      setErrors(result.errors);
      const keys = Object.keys(result.errors);
      if (keys.every((k) => k === "planTerms")) {
        document.getElementById(`${uid}-planterms`)?.focus();
        return;
      }
      go(stepForErrors(keys));
      setBanner("A couple of details need another look.");
      return;
    }
    setBanner(`${result.message} You can also call or text ${site.phone.display} and we'll book you by hand.`);
  }

  // ---------------------------------------------------------------- render

  if (requestDone) {
    return (
      <div className={styles.app}>
        <RequestDone request={requestDone.request} delivery={requestDone.delivery} notice={requestDone.notice} name={draft.name} titleLevel={page ? "h2" : "h3"} />
      </div>
    );
  }

  const minMonth = meta ? monthStart(addDays(meta.today, meta.minLeadDays)) : null;
  const maxMonth = meta ? monthStart(addDays(meta.today, meta.horizonDays)) : null;
  const mode = quoteMode ? "quote" : "booking";

  const summary = (
    <Summary
      services={draft.services}
      quoteServices={quoteServices}
      pkgName={pkg?.name}
      pkgPrice={pkg ? `${pkg.isFrom ? "from " : ""}$${pkg.price}` : undefined}
      rinseOn={!!pkg && draft.rinse}
      planLabel={plan ? `${plan.label}, ${planRules.discountPercent}% off` : undefined}
      planSave={plan && regular !== null ? `−$${planSaving(regular)}` : undefined}
      referralLine={referral && pkg ? { label: plan ? "$30 off the first cleaning" : "$30 off", amt: `−$${off}` } : undefined}
      windowsLine={wSize || wScope ? [wScope?.label, wSize?.name].filter(Boolean).join(", ") : windowOn ? "—" : undefined}
      windowsAmt={wSize && wScope ? (wRegular === null ? "Quote" : `$${wRegular}`) : undefined}
      windowPlanLine={windowPlan ? `Quarterly, ${planRules.discountPercent}% off` : undefined}
      windowPlanSave={windowPlan && wRegular !== null ? `−$${planSaving(wRegular)}` : undefined}
      screenNote={windowOn ? draft.screenNote : ""}
      day={quoteMode ? null : draft.date ? formatShort(draft.date) + (dayOnly ? "" : `, ${slotLabel(draft.slotId)}`) : "—"}
      where={draft.street && draft.city ? `${draft.street}, ${draft.city}` : "—"}
      quoteMode={quoteMode}
      totalText={
        quoteMode
          ? "Custom quote"
          : total !== null
            ? `${from}$${total}`
            : "—"
      }
      totalLabel={quoteMode ? "Price" : mixed ? "To book" : onPlan ? "This visit" : "Total"}
      note={
        (quoteMode
          ? guardsOn
            ? "Jimmy sets up a date to measure and quote."
            : "Jimmy sends you a price before anything is booked."
          : onPlan
            ? money
              ? `Invoiced after this visit: ${from}$${money.invoice}, ${money.oneTime ? `the plan year plus $${money.oneTime} one-time` : "the plan year up front"}.`
              : "The plan year is paid up front, after the first cleaning."
            : "Paid after the job. Nothing is charged today.") +
        (mixed ? ` ${serviceList(quoteServices)}: quoted separately, not booked.` : "")
      }
    />
  );

  return (
    <div className={styles.app} data-mode={mode}>
      <ol className={styles.progress} style={{ "--steps": steps.length } as React.CSSProperties} aria-label="Steps">
        {steps.map((id, i) => {
          const state = i < stepIndex ? "done" : i === stepIndex ? "now" : "todo";
          return (
            <li key={id} data-state={state}>
              {i < stepIndex ? (
                <button type="button" onClick={() => go(id)}>
                  <span className={styles.stepNum}>{i + 1}</span>
                  <span className={styles.stepLabel}>{stepNames[id]}</span>
                  <span className="vh"> (done, edit)</span>
                </button>
              ) : (
                <span aria-current={i === stepIndex ? "step" : undefined}>
                  <span className={styles.stepNum}>{i + 1}</span>
                  <span className={styles.stepLabel}>{stepNames[id]}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <div className={styles.body}>
        <div className={styles.main}>
          <div role="status" aria-live="assertive" className={banner ? styles.banner : "vh"}>
            {banner}
          </div>

          <div key={step} className={styles.stepPane}>
            {/* ---------------- Service ---------------- */}
            {step === "service" && (
              <fieldset className={styles.fieldset} aria-describedby={errors.services ? `${uid}-services-err` : undefined}>
                <legend>
                  <StepTitle ref={headingRef} tabIndex={-1} className={styles.stepTitle}>
                    What would you like done?
                  </StepTitle>
                </legend>
                <p className={styles.pickAny}>Pick one, two or all three.</p>
                <div className={styles.choices}>
                  {CHOICES.map((c, i) => (
                    <label key={c.id} className={styles.choice} data-kind={c.id}>
                      <input
                        type="checkbox"
                        id={i === 0 ? `${uid}-services` : undefined}
                        name={`${uid}-service-${c.id}`}
                        checked={draft.services.includes(c.id)}
                        onChange={(e) => toggleService(c.id, e.target.checked)}
                      />
                      <span className={styles.choiceBox} aria-hidden="true" />
                      <ServiceMark kind={c.id} className={styles.choiceMark} />
                      <span className={styles.choiceName}>{c.name}</span>
                      <span className={styles.choiceLine}>{c.line}</span>
                    </label>
                  ))}
                </div>
                {errors.services && (
                  <p id={`${uid}-services-err`} className={styles.err}>
                    {errors.services}
                  </p>
                )}
                {guardsOn && (
                  <div className={styles.quoteNote} role="note">
                    <p>
                      <strong>Gutter guards have to be measured first.</strong> Jimmy will get back to you {quoteVisit()}.{" "}
                      {guards.includedCleaning}
                    </p>
                    {gutterOn && (
                      <p>
                        You&rsquo;ve also picked a gutter cleaning. Keep it if you want your gutters cleaned sooner, as its own paid visit.
                      </p>
                    )}
                    <p>{guardGuarantee.text}</p>
                  </div>
                )}
              </fieldset>
            )}

            {/* ---------------- Your home ---------------- */}
            {step === "home" && (
              <div>
                <StepTitle ref={headingRef} tabIndex={-1} className={styles.stepTitle}>
                  {gutterOn && windowOn ? "Tell us about the house" : gutterOn ? "Which one looks like your house?" : "Tell us about the windows"}
                </StepTitle>
                {gutterOn && planPicked && draft.plan && (
                  <p className={styles.planPicked} role="status">
                    <strong>
                      {getPlanFrequency(draft.plan)?.label} gutter plan selected: {planRules.discountPercent}% off every gutter cleaning.
                    </strong>{" "}
                    Pick your house and a day for the first cleaning, and we&rsquo;ll set aside days for the rest.{" "}
                    <a href={`#${uid}-plan`} className={styles.planChange}>
                      Change it
                    </a>
                  </p>
                )}

                {gutterOn && (
                  <fieldset className={styles.group} aria-describedby={errors.packageId ? `${uid}-pkg-err` : undefined}>
                    <legend className={styles.groupTitle}>{windowOn ? "Gutters: the house" : <span className="vh">House type</span>}</legend>
                    <div className={styles.houses}>
                      {packages.map((p, i) => (
                        <label key={p.id} className={styles.houseOpt}>
                          <input
                            type="radio"
                            id={i === 0 ? `${uid}-packageId` : undefined}
                            name={`${uid}-pkg`}
                            value={p.id}
                            checked={draft.packageId === p.id}
                            onChange={() => set("packageId", p.id)}
                          />
                          <House shape={p.shape} className={styles.houseSvg} />
                          <span className={styles.houseText}>
                            <span className={styles.houseName}>{p.name}</span>
                            <span className={styles.houseFits}>{p.fits}</span>
                          </span>
                          <span className={styles.housePrice}>
                            {cardPrice(p) !== p.price ? (
                              <>
                                <s className={styles.housePriceWas}>
                                  <span className="vh">Regular price </span>${p.price}
                                </s>
                                <span className="vh">{plan ? ", each cleaning on your plan " : ", this cleaning "}</span>
                                {p.isFrom && <small>from </small>}${cardPrice(p)}
                              </>
                            ) : (
                              <>
                                {p.isFrom && <small>from </small>}${p.price}
                              </>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                    {errors.packageId && (
                      <p id={`${uid}-pkg-err`} className={styles.err}>
                        {errors.packageId}
                      </p>
                    )}
                    {pkg?.needsQuote && (
                      <p className={styles.hint}>
                        For bigger houses we confirm the final gutter price with you before the visit. Booking a day now just holds your spot.
                      </p>
                    )}

                    <label className={styles.rinseOpt}>
                      <input type="checkbox" checked={draft.rinse} onChange={(e) => set("rinse", e.target.checked)} />
                      <span>
                        <strong>
                          Add a gutter rinse, +${rinse.price}
                          {rinse.regularPrice && <span className={styles.was}> (normally ${rinse.regularPrice})</span>}
                        </strong>
                        <span className={styles.rinseText}>{rinse.short}</span>
                      </span>
                    </label>

                    <fieldset id={`${uid}-plan`} className={styles.repeat} data-picked={(planPicked && draft.plan) || undefined} aria-describedby={`${uid}-repeat-why`}>
                      <legend>
                        {windowOn ? "Gutter cleaning on a schedule?" : "Want this on a schedule?"}{" "}
                        <span className={styles.repeatDeal}>Plans are {planRules.discountPercent}% off</span>
                      </legend>
                      <div className={styles.repeatOpts}>
                        {[{ id: "", label: "Just this once", perYear: 0 }, ...planFrequencies].map((f) => (
                          <label key={f.id} className={styles.repeatOpt}>
                            <input type="radio" name={`${uid}-plan`} checked={draft.plan === f.id} onChange={() => set("plan", f.id)} />
                            <span>
                              {f.label}
                              {f.id === recommendedPlan && <span className={styles.repeatTag}>Recommended</span>}
                              {f.id && regular !== null && (
                                <span className={styles.repeatSave}>
                                  saves {from}${planSaving(regular) * f.perYear} a year
                                </span>
                              )}
                            </span>
                          </label>
                        ))}
                      </div>
                      <p id={`${uid}-repeat-why`} className={styles.repeatWhy}>
                        Every gutter cleaning on a plan is {planRules.discountPercent}% off. You pay for the whole year up front, in one
                        payment after the first cleaning, and the plan renews every year until you cancel. You&rsquo;ll see the terms
                        before you book. The days for your next visits are set aside when you book. {recommendedWhy}
                      </p>
                    </fieldset>
                  </fieldset>
                )}

                {windowOn && (
                  <div className={styles.windowBlock}>
                    <fieldset className={styles.group} aria-describedby={errors.windowSize ? `${uid}-wsize-err` : undefined}>
                      <legend className={styles.groupTitle}>{gutterOn ? "Windows: how big is the home?" : "How big is the home?"}</legend>
                      <div className={styles.sizes}>
                        {windowSizes.map((s, i) => (
                          <label key={s.id} className={styles.houseOpt}>
                            <input
                              type="radio"
                              id={i === 0 ? `${uid}-windowSize` : undefined}
                              name={`${uid}-wsize`}
                              value={s.id}
                              checked={draft.windowSize === s.id}
                              onChange={() => set("windowSize", s.id)}
                            />
                            <House shape={s.id === "one-story" ? "ranch" : s.id === "two-story" ? "colonial" : "large"} className={styles.houseSvg} />
                            <span className={styles.houseText}>
                              <span className={styles.houseName}>{s.name}</span>
                              <span className={styles.houseFits}>{s.fits}</span>
                            </span>
                            <span className={styles.housePrice} data-quote={sizePrice(s.id) === null || undefined}>
                              {sizePrice(s.id) === null ? "Custom quote" : `$${sizePrice(s.id)}`}
                            </span>
                          </label>
                        ))}
                      </div>
                      {errors.windowSize && (
                        <p id={`${uid}-wsize-err`} className={styles.err}>
                          {errors.windowSize}
                        </p>
                      )}
                    </fieldset>

                    <fieldset className={styles.group} aria-describedby={errors.windowScope ? `${uid}-wscope-err` : undefined}>
                      <legend className={styles.groupTitle}>Which side of the glass?</legend>
                      <div className={styles.scopes}>
                        {windowScopes.map((s, i) => (
                          <label key={s.id} className={styles.scopeOpt}>
                            <input
                              type="radio"
                              id={i === 0 ? `${uid}-windowScope` : undefined}
                              name={`${uid}-wscope`}
                              value={s.id}
                              checked={draft.windowScope === s.id}
                              onChange={() => set("windowScope", s.id)}
                            />
                            <span className={styles.scopeName}>{s.label}</span>
                            <span className={styles.scopeLine}>{s.detail}</span>
                          </label>
                        ))}
                      </div>
                      {errors.windowScope && (
                        <p id={`${uid}-wscope-err`} className={styles.err}>
                          {errors.windowScope}
                        </p>
                      )}
                    </fieldset>

                    <fieldset className={styles.group} aria-describedby={`${uid}-wfreq-why`}>
                      <legend className={styles.groupTitle}>How often should we clean the windows?</legend>
                      <div className={styles.scopes}>
                        {windowFrequencies.map((f) => (
                          <label key={f.id} className={styles.scopeOpt}>
                            <input
                              type="radio"
                              name={`${uid}-wfreq`}
                              checked={draft.windowPlan === f.id}
                              onChange={() => set("windowPlan", f.id)}
                            />
                            <span className={styles.scopeName}>{f.label}</span>
                            <span className={styles.scopeLine}>
                              {f.id
                                ? wRegular !== null
                                  ? `${planRules.discountPercent}% off: $${planPrice(wRegular)} a cleaning instead of $${wRegular}`
                                  : `${planRules.discountPercent}% off every cleaning`
                                : wRegular !== null
                                  ? `$${wRegular}, paid after the job`
                                  : "Paid after the job"}
                            </span>
                          </label>
                        ))}
                      </div>
                      {draft.windowPlan && (
                        <p id={`${uid}-wfreq-why`} className={styles.repeatWhy}>
                          {windowQuoted
                            ? `Jimmy will quote the quarterly price, with the ${planRules.discountPercent}% taken off. Nothing recurring starts until you agree to it.`
                            : "You pay for the year, 4 cleanings, in one payment after the first one. It renews every year until you cancel, and the days for your next visits are set aside when you book. You’ll see the terms before you book."}
                        </p>
                      )}
                      {draft.windowPlan && gutterOn && draft.plan !== "3-months" && !windowQuoted && (
                        <p className={styles.matchPlan}>
                          Want the gutters done on the same visits?{" "}
                          <button type="button" className={styles.linkBtn} onClick={() => set("plan", "3-months")}>
                            Make the gutter cleaning quarterly too
                          </button>
                        </p>
                      )}
                    </fieldset>

                    {interiorOn && (
                      <p className={styles.mustHome} role="note">
                        <strong>{windowPolicies.interiorHome}</strong>
                        {!interior.prices && " Interior prices aren’t on the site yet, so the windows go to Jimmy as a quote request first."}
                      </p>
                    )}
                    {windowQuoted && (
                      <p className={styles.quoteNote} role="note">
                        {wSize?.price === null ? "Windows on a large home get a custom quote." : "These windows get a custom quote."}{" "}
                        {guardsOn
                          ? "Jimmy will quote them when he comes out to measure for the gutter guards."
                          : "Jimmy will come back to you with a price, and nothing is booked for the windows until you say yes."}
                        {gutterOn && " Your gutter cleaning can still be booked now."}
                      </p>
                    )}

                    <div className={styles.screens}>
                      <p className={styles.screensRule}>{windowPolicies.screens}</p>
                      <Field id={`${uid}-screenNote`} label={windowPolicies.screenNoteLabel} optional wide>
                        <textarea rows={2} value={draft.screenNote} onChange={(e) => set("screenNote", e.target.value)} />
                      </Field>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---------------- Day ---------------- */}
            {step === "day" && (
              <div>
                <StepTitle ref={headingRef} tabIndex={-1} className={styles.stepTitle}>
                  {dayOnly ? "Pick a day" : "Pick a day, then a start time"}
                </StepTitle>
                {meta?.demo && <DemoNote />}
                {loadError && (
                  <p className={styles.err}>
                    We couldn&rsquo;t load the schedule.{" "}
                    <button type="button" className={styles.linkBtn} onClick={() => setRetry((n) => n + 1)}>
                      Try again
                    </button>{" "}
                    or call {site.phone.display}.
                  </p>
                )}
                <div className={styles.when}>
                  {month && meta ? (
                    <Calendar
                      titleLevel={page ? "h3" : "h4"}
                      month={month}
                      days={monthDays}
                      selected={draft.date}
                      today={meta.today}
                      maxPerDay={meta.maxJobsPerDay}
                      canPrev={!!minMonth && month > minMonth}
                      canNext={!!maxMonth && month < maxMonth}
                      onMonth={(delta) => {
                        seekOpenMonth.current = false;
                        setMonth(addMonths(month, delta));
                      }}
                      onSelect={(date) => {
                        setDraft((d) => ({ ...d, date, slotId: d.date === date ? d.slotId : null }));
                        setErrors({});
                        setBanner(null);
                        if (!dayOnly && window.matchMedia("(max-width: 899px)").matches) {
                          requestAnimationFrame(() => timesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
                        }
                      }}
                    />
                  ) : (
                    <div className={styles.calLoading} aria-busy="true">
                      <span className="vh">Checking the schedule…</span>
                      <div className={styles.skHead} aria-hidden="true">
                        <span className="skel" />
                      </div>
                      <div className={styles.skGrid} aria-hidden="true">
                        {Array.from({ length: 35 }, (_, i) => (
                          <span key={i} className="skel" />
                        ))}
                      </div>
                    </div>
                  )}

                  {dayOnly ? (
                    <div className={styles.times} ref={timesRef as React.Ref<HTMLDivElement>}>
                      <p className={styles.timesTitle}>{draft.date ? formatShort(draft.date) : "What to expect"}</p>
                      <ul className={styles.dayOnlyNotes}>
                        <li>We don&rsquo;t normally give an exact arrival time. If you need one, ask in the additional information box on the next step.</li>
                        {interiorOn && !windowQuoted && <li className={styles.noteStrong}>{windowPolicies.interiorHome}</li>}
                        {!windowOn && <li>You don&rsquo;t need to be home.</li>}
                        {onPlan && <li>This is your first visit. We set aside days for the rest of the year, on or near the same date.</li>}
                        {mixed && (
                          <li className={styles.noteStrong}>
                            This day is for the {serviceList(services).toLowerCase()}. {serviceList(quoteServices)}:{" "}
                            {guardsOn ? "Jimmy sets up a separate date to measure and quote." : "Jimmy sends a price first."}
                          </li>
                        )}
                        {windowOn && !windowQuoted && <li className={styles.noteStrong}>{windowPolicies.screens}</li>}
                        <li>An invoice follows once the work is done.</li>
                      </ul>
                      {errors.slotId && (
                        <p className={styles.err} role="alert">
                          {errors.slotId}
                        </p>
                      )}
                    </div>
                  ) : (
                    <fieldset ref={timesRef} className={styles.times} aria-busy={dayLoading}>
                      <legend className={styles.timesTitle}>{draft.date ? `Start times, ${formatShort(draft.date)}` : "Start times"}</legend>
                      {!draft.date && <p className={styles.timesEmpty}>Pick a day to see its open times.</p>}
                      {draft.date && dayLoading && !day && <p className={styles.timesEmpty}>Checking…</p>}
                      {draft.date && day && day.date === draft.date && (
                        <div className={styles.slotList} data-loading={dayLoading || undefined}>
                          {day.slots.map((s) => {
                            const open = s.state === "open";
                            return (
                              <label key={s.id} className={styles.slot} data-state={s.state}>
                                <input
                                  type="radio"
                                  name={`${uid}-slot`}
                                  value={s.id}
                                  disabled={!open}
                                  checked={draft.slotId === s.id}
                                  onChange={() => {
                                    set("slotId", s.id);
                                    setErrors({});
                                  }}
                                />
                                <span className={styles.slotTime}>{s.label}</span>
                                <span className={styles.slotState}>
                                  {open ? s.part : s.state === "taken" ? "Booked" : s.state === "closed" ? "Closed" : "Day's full"}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                      {errors.slotId && (
                        <p className={styles.err} role="alert">
                          {errors.slotId}
                        </p>
                      )}
                    </fieldset>
                  )}
                </div>
              </div>
            )}

            {/* ---------------- Address & contact ---------------- */}
            {step === "contact" && (
              <div>
                <StepTitle ref={headingRef} tabIndex={-1} className={styles.stepTitle}>
                  Where&rsquo;s the house, and who do we talk to?
                </StepTitle>
                <div className={styles.form}>
                  <Field id={`${uid}-street`} label="Street address" error={errors.street} wide>
                    <input autoComplete="address-line1" value={draft.street} onChange={(e) => set("street", e.target.value)} />
                  </Field>
                  <Field id={`${uid}-city`} label="Town" error={errors.city}>
                    <input autoComplete="address-level2" list={`${uid}-towns`} value={draft.city} onChange={(e) => set("city", e.target.value)} />
                  </Field>
                  <datalist id={`${uid}-towns`}>
                    {areaPlaces.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <Field id={`${uid}-zip`} label="ZIP" error={errors.zip}>
                    <input
                      autoComplete="postal-code"
                      inputMode="numeric"
                      maxLength={5}
                      value={draft.zip}
                      onChange={(e) => set("zip", e.target.value.replace(/\D/g, "").slice(0, 5))}
                    />
                  </Field>
                  <Field id={`${uid}-name`} label="Your name" error={errors.name} wide>
                    <input autoComplete="name" value={draft.name} onChange={(e) => set("name", e.target.value)} />
                  </Field>
                  <Field id={`${uid}-phone`} label="Mobile number" error={errors.phone}>
                    <input
                      type="tel"
                      autoComplete="tel-national"
                      inputMode="tel"
                      value={draft.phone}
                      onChange={(e) => set("phone", e.target.value)}
                      onBlur={(e) => set("phone", formatPhone(e.target.value))}
                    />
                  </Field>
                  <Field id={`${uid}-email`} label="Email" error={errors.email} note={quoteMode ? guardsOn ? "So Jimmy can set up a date for the quote." : "So Jimmy can send you the quote." : "So Jimmy can reach you about your booking."}>
                    <input type="email" autoComplete="email" inputMode="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
                  </Field>
                  <Field
                    id={`${uid}-notes`}
                    label={additionalInfo.label}
                    note={quoteMode ? (windowOn ? "Roughly how many windows, French panes, skylights, the best time to call." : "Tall trees over the roof, a steep pitch, the best time to call.") : additionalInfo.note}
                    optional
                    wide
                  >
                    <textarea rows={3} placeholder={quoteMode ? undefined : additionalInfo.placeholder} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
                  </Field>
                  <Trap value={draft.company} onChange={(v) => set("company", v)} />
                </div>
              </div>
            )}

            {/* ---------------- Check & book / send ---------------- */}
            {step === "review" && draft.services.length > 0 && (quoteMode || draft.date) && (
              <div>
                <StepTitle ref={headingRef} tabIndex={-1} className={styles.stepTitle}>
                  {quoteMode ? "Look it over, then send it to Jimmy" : mixed ? "Look it over, then book and send" : "Look it over, then book"}
                </StepTitle>
                {quoteMode && (
                  <p className={styles.quoteNote} role="note">
                    <strong>This is a quote request, not a booking.</strong> {guardsOn
                      ? `Jimmy will get back to you ${quoteVisit(windowOn)}.`
                      : "No day is held and no price is confirmed until Jimmy gets back to you."}
                  </p>
                )}
                <dl className={styles.review}>
                  {services.length > 0 && (
                    <ReviewRow label={mixed ? "Booking" : "Services"} onChange={referral ? undefined : () => go("service")}>
                      {serviceList(services)}
                    </ReviewRow>
                  )}
                  {quoteServices.length > 0 && (
                    <ReviewRow label="Asking for a quote" onChange={() => go("service")}>
                      {serviceList(quoteServices)}
                    </ReviewRow>
                  )}
                  {pkg && (
                    <ReviewRow label="House" onChange={() => go("home")}>
                      {pkg.name}
                      {draft.rinse && ", with a rinse"}
                    </ReviewRow>
                  )}
                  {gutterOn && (
                    <ReviewRow label={windowOn ? "Gutters, how often" : "Schedule"} onChange={() => go("home")}>
                      {plan ? `${plan.label}, ${planRules.discountPercent}% off every gutter cleaning` : "Just this once"}
                    </ReviewRow>
                  )}
                  {wSize && wScope && (
                    <ReviewRow label="Windows" onChange={() => go("home")}>
                      {wScope.label}, {wSize.name}
                    </ReviewRow>
                  )}
                  {windowOn && (
                    <ReviewRow label="Windows, how often" onChange={() => go("home")}>
                      {windowFrequencies.find((f) => f.id === draft.windowPlan)?.label}
                      {windowPlan && `, ${planRules.discountPercent}% off`}
                    </ReviewRow>
                  )}
                  {windowOn && (
                    <ReviewRow label="Screens" onChange={() => go("home")}>
                      {draft.screenNote ? draft.screenNote : "All removed before we arrive"}
                    </ReviewRow>
                  )}
                  {!quoteMode && draft.date && (
                    <ReviewRow label="When" onChange={() => go("day")}>
                      {formatLong(draft.date)}
                      {!dayOnly && `, ${slotLabel(draft.slotId)}`}
                    </ReviewRow>
                  )}
                  <ReviewRow label="Where" onChange={() => go("contact")}>
                    {draft.street}, {draft.city} {draft.zip}
                  </ReviewRow>
                  <ReviewRow label="Contact" onChange={() => go("contact")}>
                    {draft.name}, {formatPhone(draft.phone)}, {draft.email}
                  </ReviewRow>
                  {referral && <ReviewRow label="Referred by">{referral.referrerName}</ReviewRow>}
                  {draft.notes && <ReviewRow label="Notes">{draft.notes}</ReviewRow>}
                </dl>

                {services.length > 0 && money && (
                  <>
                    {money.gutter !== null && (money.window !== null || plan || off > 0) && q && (
                      <p className={styles.yearLine}>
                        <span>
                          Gutter cleaning{plan ? `, ${planRules.discountPercent}% off on your plan` : ""}
                          {off > 0 ? `, $${off} referral discount` : ""}
                        </span>
                        <strong>
                          {q.thisCleaning !== q.regular && (
                            <>
                              <s className={styles.totalWas}>
                                <span className="vh">Regular price </span>${q.regular}
                              </s>{" "}
                              <span className="vh">Your price </span>
                            </>
                          )}
                          {from}${money.gutter}
                        </strong>
                      </p>
                    )}
                    {money.window !== null && (money.gutter !== null || bookedWindowPlan) && (
                      <p className={styles.yearLine}>
                        <span>
                          Window cleaning, {wScope?.label.toLowerCase()}
                          {bookedWindowPlan ? `, ${planRules.discountPercent}% off quarterly` : ""}
                        </span>
                        <strong>
                          {wRegular !== null && wRegular !== money.window && (
                            <>
                              <s className={styles.totalWas}>
                                <span className="vh">Regular price </span>${wRegular}
                              </s>{" "}
                              <span className="vh">Your price </span>
                            </>
                          )}
                          ${money.window}
                        </strong>
                      </p>
                    )}
                    <p className={styles.totalLine}>
                      <span>{pkg?.needsQuote ? "This visit, starting at" : onPlan || money.window !== null ? "This visit" : "Total"}</span>
                      <strong>${total}</strong>
                    </p>
                    {money.gutterYear !== null && plan && (
                      <p className={styles.yearLine}>
                        <span>
                          The gutter plan year ({plan.perYear} &times; ${money.gutterPerVisit}
                          {off > 0 && ` − $${off}`})
                        </span>
                        <strong>
                          {from}${money.gutterYear}
                        </strong>
                      </p>
                    )}
                    {money.windowYear !== null && bookedWindowPlan && (
                      <p className={styles.yearLine}>
                        <span>
                          The window plan year ({bookedWindowPlan.perYear} &times; ${money.window})
                        </span>
                        <strong>${money.windowYear}</strong>
                      </p>
                    )}
                    {onPlan && (
                      <p className={styles.yearLine}>
                        <span>
                          Invoice after this first visit
                          {money.oneTime ? `: the plan year up front, plus $${money.oneTime} one-time` : ": the plan year, paid up front"}
                        </span>
                        <strong>
                          {from}${money.invoice}
                        </strong>
                      </p>
                    )}
                  </>
                )}
                {quoteServices.length > 0 && (
                  <div className={mixed ? styles.quoteNote : undefined} role={mixed ? "note" : undefined}>
                    <p className={mixed ? styles.quoteLine : styles.totalLine}>
                      <span>{serviceList(quoteServices)}</span>
                      <strong className={styles.quoteWord}>Custom quote</strong>
                    </p>
                    {mixed && (
                      <p>
                        This part is a request, not a booking. It isn&rsquo;t in the price above, and {guardsOn
                          ? `Jimmy will get back to you ${quoteVisit(windowQuoted)}.`
                          : "nothing is scheduled for it until you agree to a price."}
                      </p>
                    )}
                    {guardsOn && <p>{guardGuarantee.text}</p>}
                  </div>
                )}

                {onPlan && !quoteMode && (
                  <PlanAgreement
                    id={`${uid}-planterms`}
                    frequencyId={plan?.id ?? ""}
                    regularPrice={regular}
                    referralOff={off}
                    priceIsFrom={!!pkg?.needsQuote}
                    windowRegularPrice={bookedWindowPlan ? wRegular : null}
                    checked={draft.planTerms}
                    onChange={(v) => set("planTerms", v)}
                    error={errors.planTerms}
                  />
                )}
                <ul className={styles.fine}>
                  {quoteMode ? (
                    <li>{guardsOn
                        ? "Nothing is charged when you send this. Once Jimmy has measured and given you a price, you choose whether to go ahead."
                        : "Nothing is booked and nothing is charged. Jimmy will call or text with a price, and you choose whether to go ahead."}</li>
                  ) : (
                    <li>
                      {onPlan && money
                        ? `Nothing is charged now. After this first visit we send one invoice, ${from}$${money.invoice}.`
                        : "Nothing is charged now. We invoice after the job."}
                    </li>
                  )}
                  {!quoteMode && (
                    <li>
                      Free to cancel or move with {site.policies.freeRescheduleHours} hours&rsquo; notice.
                      {site.policies.lateCancelFeeDollars !== null &&
                        ` Inside ${site.policies.freeRescheduleHours} hours, a cancellation may cost $${site.policies.lateCancelFeeDollars}.`}{" "}
                      Bad weather means we reschedule at no cost.
                    </li>
                  )}
                  {interiorOn && <li className={styles.noteStrong}>{windowPolicies.interiorHome}</li>}
                  {windowOn && (
                    <li className={styles.noteStrong}>
                      {mixed && windowQuoted ? "For the windows, once you’ve agreed a price: " : ""}
                      {windowPolicies.screens}
                    </li>
                  )}
                  {!quoteMode && dayOnly && <li>We don&rsquo;t normally give an exact arrival time{windowOn ? "" : ", and you don’t need to be home"}.</li>}
                  {pkg?.needsQuote && !quoteMode && <li>We&rsquo;ll confirm the final gutter price with you before the visit.</li>}
                  <li>
                    By {quoteMode ? "sending this" : "booking"}, you agree to our{" "}
                    <a href={legalPaths.terms} target="_blank" rel="noopener">
                      Terms of Service
                    </a>{" "}
                    and{" "}
                    <a href={legalPaths.privacy} target="_blank" rel="noopener">
                      Privacy Policy
                    </a>
                    , and to calls, texts and emails about your {quoteMode ? "request" : "booking"}.
                  </li>
                </ul>
              </div>
            )}
          </div>

            <div className={styles.actions}>
              {stepIndex > 0 ? (
                <button type="button" className={styles.back} onClick={() => go(steps[stepIndex - 1]!)}>
                  ← Back
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                className={styles.actTotal}
                onClick={() => setSummaryOpen((o) => !o)}
                aria-expanded={summaryOpen}
                aria-controls={`${uid}-sheet`}
              >
                <span className={styles.actTag}>{quoteMode ? "Quote request" : mixed ? "Booking + quote" : "Appointment"}</span>
                <span className={styles.actAmt}>{quoteMode ? "Quote" : total !== null ? `${from}$${total}` : "Summary"}</span>
              </button>
              {step !== "review" ? (
                <button type="button" className="btn" onClick={next}>
                  {{ home: "Continue", day: "Choose a day", contact: "Add your address", review: "Review", service: "Continue" }[steps[stepIndex + 1] ?? "review"]}
                  <span className="arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ) : (
                <button type="button" className="btn btn--sky" onClick={submit} disabled={submitting} aria-busy={submitting}>
                  {submitting
                    ? submitStage === "opening"
                      ? "Booked. Opening your confirmation…"
                      : submitStage === "notifying"
                        ? "Sending it to Jimmy…"
                        : quoteMode
                          ? "Saving your request…"
                          : "Checking the schedule…"
                    : quoteMode
                      ? "Send my quote request"
                      : `Book ${draft.date ? formatShort(draft.date) : ""}${dayOnly ? "" : `, ${slotLabel(draft.slotId)}`}${mixed ? " and ask for the quote" : ""}`}
                </button>
              )}
              <div id={`${uid}-sheet`} className={styles.sheet} hidden={!summaryOpen}>
                {summary}
              </div>
            </div>
        </div>

        {/* Running summary, like a work order filling in. Sticky beside the form on wide screens. */}
        <aside className={styles.ticket} aria-label={quoteMode ? "Your quote request so far" : "Your booking so far"}>
          <div className={styles.ticketInner}>{summary}</div>
        </aside>
      </div>
    </div>
  );
}

function ReviewRow({ label, onChange, children }: { label: string; onChange?: () => void; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
      {onChange ? (
        <button type="button" className={styles.linkBtn} onClick={onChange}>
          Change<span className="vh"> {label.toLowerCase()}</span>
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

function Summary(p: {
  services: ServiceId[];
  /** Those of them that go to Jimmy for a price */
  quoteServices: ServiceId[];
  pkgName?: string;
  pkgPrice?: string;
  rinseOn: boolean;
  planLabel?: string;
  planSave?: string;
  referralLine?: { label: string; amt: string };
  windowsLine?: string;
  windowsAmt?: string;
  windowPlanLine?: string;
  windowPlanSave?: string;
  screenNote: string;
  day: string | null;
  where: string;
  quoteMode: boolean;
  totalText: string;
  totalLabel: string;
  note: string;
}) {
  const gutter = p.services.includes("gutter");
  return (
    <>
      <p className={styles.ticketHead}>
        Work order <span className={styles.ticketMode} data-quote={p.quoteMode || undefined}>{p.quoteMode ? "Quote request" : p.quoteServices.length ? "Booking + quote" : "Appointment"}</span>
      </p>
      <dl>
        <div>
          <dt>Service</dt>
          <dd>{p.services.length ? p.services.map((id) => ({ gutter: "Gutters", window: "Windows", guards: "Gutter guards" })[id]).join(" + ") : "—"}</dd>
        </div>
        {gutter && (
          <div>
            <dt>House</dt>
            <dd>{p.pkgName ?? "—"}</dd>
            <dd className={styles.amt}>{p.pkgPrice ?? ""}</dd>
          </div>
        )}
        {gutter && p.rinseOn && (
          <div>
            <dt>Rinse</dt>
            <dd>Yes</dd>
            <dd className={styles.amt}>+${rinse.price}</dd>
          </div>
        )}
        {gutter && p.planLabel && (
          <div>
            <dt>Plan</dt>
            <dd>{p.planLabel}</dd>
            <dd className={styles.amt}>{p.planSave ?? ""}</dd>
          </div>
        )}
        {p.referralLine && (
          <div>
            <dt>Referral</dt>
            <dd>{p.referralLine.label}</dd>
            <dd className={styles.amt}>{p.referralLine.amt}</dd>
          </div>
        )}
        {p.windowsLine && (
          <div>
            <dt>Windows</dt>
            <dd>{p.windowsLine}</dd>
            <dd className={styles.amt}>{p.windowsAmt ?? ""}</dd>
          </div>
        )}
        {p.windowsLine && p.windowPlanLine && (
          <div>
            <dt>Repeat</dt>
            <dd>{p.windowPlanLine}</dd>
            <dd className={styles.amt}>{p.windowPlanSave ?? ""}</dd>
          </div>
        )}
        {p.services.includes("guards") && (
          <div>
            <dt>Guards</dt>
            <dd>Jimmy sets a date to measure</dd>
            <dd className={styles.amt}>Quote</dd>
          </div>
        )}
        {p.windowsLine && (
          <div>
            <dt>Screens</dt>
            <dd>{p.screenNote ? `Note: ${p.screenNote}` : "Removed before we arrive"}</dd>
          </div>
        )}
        {p.day !== null && (
          <div>
            <dt>Day</dt>
            <dd>{p.day}</dd>
          </div>
        )}
        <div>
          <dt>Where</dt>
          <dd>{p.where}</dd>
        </div>
      </dl>
      <p className={styles.ticketTotal}>
        <span>{p.totalLabel}</span>
        <strong data-quote={p.quoteMode || undefined}>{p.totalText}</strong>
      </p>
      <p className={styles.ticketNote}>{p.note}</p>
    </>
  );
}

/** Rough local "today" just to make the first request; the server's answer replaces it. */
function todayGuess() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
