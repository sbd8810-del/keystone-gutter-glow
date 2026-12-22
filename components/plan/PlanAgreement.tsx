"use client";

import { legalPaths } from "@/content/legalPaths";
import { getPlanFrequency, planAnnualTotal, planPrice, planRules } from "@/content/plans";
import { site } from "@/content/site";
import styles from "./PlanAgreement.module.css";

// The recurring-plan agreement, wherever someone signs up for a plan: the key terms in plain
// sight (with this customer's own numbers), then a box they have to tick. It is never ticked for
// them. The full wording is the Recurring Plan Terms page (content/legal.tsx).

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function PlanAgreement({
  id,
  frequencyId,
  regularPrice,
  referralOff = 0,
  priceIsFrom,
  windowRegularPrice = null,
  checked,
  onChange,
  error,
}: {
  id: string;
  /** The gutter plan, or "" when only the windows are on a plan */
  frequencyId: string;
  /** Regular price of one cleaning, rinse included, or null if not known yet. The plan price is 10% off it. */
  regularPrice: number | null;
  /** A referral discount on the first cleaning, which comes off the first year's payment */
  referralOff?: number;
  /** "Starting at" pricing: the exact price is confirmed before the first cleaning */
  priceIsFrom?: boolean;
  /** Quarterly windows: the regular price of one cleaning. null when the windows aren't on a plan. */
  windowRegularPrice?: number | null;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  const plan = getPlanFrequency(frequencyId);
  const windowPlan = windowRegularPrice !== null ? getPlanFrequency("3-months") : undefined;
  if (!plan && !windowPlan) return null;
  const perCleaning = plan && regularPrice !== null ? planPrice(regularPrice) : null;
  const annual = plan && perCleaning !== null ? planAnnualTotal(perCleaning, plan.id) : null;
  const windowEach = windowRegularPrice !== null ? planPrice(windowRegularPrice) : null;
  const windowYear = windowEach !== null ? planAnnualTotal(windowEach, "3-months") : null;
  const from = priceIsFrom ? "from " : "";
  const [far, near] = planRules.noticeHours;

  return (
    <div className={styles.box} data-invalid={error ? "" : undefined}>
      <p className={styles.title}>Recurring plan terms</p>
      <ul className={styles.list} id={`${id}-summary`}>
        {plan && <li>
          {windowPlan ? "Gutters, " : ""}<strong>{windowPlan ? plan.label.toLowerCase() : plan.label}:</strong> {plan.visits}, each <strong>{planRules.discountPercent}% off</strong>
          {perCleaning !== null ? (
            <>
              : {from}
              {money(perCleaning)} a cleaning instead of {from}
              {money(regularPrice!)}.
            </>
          ) : (
            "."
          )}
        </li>}
        {windowPlan && windowEach !== null && (
          <li>
            Windows, <strong>{windowPlan.label.toLowerCase()}:</strong> {windowPlan.visits}, each{" "}
            <strong>{planRules.discountPercent}% off</strong>: {money(windowEach)} a cleaning instead of {money(windowRegularPrice!)}.
          </li>
        )}
        <li>
          You pay for the <strong>whole year up front</strong>
          {windowYear !== null && (
            <>
              , <strong>{money(windowYear)}</strong> for the windows ({windowPlan!.perYear} &times; {money(windowEach!)})
              {annual !== null && " and"}
            </>
          )}
          {plan && annual !== null && (
            <>
              {windowYear === null && ","} {from}
              <strong>{money(annual)}</strong>{windowYear !== null && " for the gutters"} ({plan.perYear} &times; {from}
              {money(perCleaning!)})
              {referralOff > 0 && (
                <>
                  , less your {money(referralOff)} referral discount the first year: {from}
                  <strong>{money(annual - referralOff)}</strong>
                </>
              )}
            </>
          )}
          , in one payment after the first cleaning
          {priceIsFrom && ". The exact price is confirmed with you before the first cleaning"}.
        </li>
        <li>
          We set aside a day for each visit when you book, show up on it, and text or email you {far} and {near} hours before. You
          don&rsquo;t need to be home{windowPlan ? ", but window screens need to be off" : ""}.
        </li>
        <li>
          It <strong>renews automatically every year until you cancel</strong>.
        </li>
        <li>
          You can cancel any time, and <strong>there&rsquo;s no fee to cancel</strong>, but{" "}
          <strong>payments already made aren&rsquo;t refunded</strong>, including for cleanings you haven&rsquo;t had yet. To cancel,
          call or text <a href={site.phone.href}>{site.phone.display}</a> or email{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </li>
        <li>
          If an invoice is still unpaid after <strong>{planRules.unpaidDays} days</strong>, we may cancel the plan, and legal
          action will be taken to collect what&rsquo;s owed.
        </li>
      </ul>
      <label className={styles.check}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-summary${error ? ` ${id}-err` : ""}`}
        />
        <span>
          I have read and agree to the{" "}
          <a href={legalPaths.planTerms} target="_blank" rel="noopener">
            Recurring Plan Terms
          </a>
          , and I understand them.
        </span>
      </label>
      {error && (
        <p id={`${id}-err`} className={styles.err}>
          {error}
        </p>
      )}
    </div>
  );
}
