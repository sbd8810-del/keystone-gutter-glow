import Link from "next/link";
import { BookLink } from "@/components/BookLink";
import { GuardDrawing } from "@/components/guards/GuardDrawing";
import { guards } from "@/content/guards";
import { legalPaths } from "@/content/legalPaths";
import { planAnnualTotal, planFrequencies, planPrice, planRules, recommendedPlan } from "@/content/plans";
import { getPackage, packages, priceLabel, rinse, startingPrice } from "@/content/pricing";
import { site } from "@/content/site";
import { interior, windowPolicies, windowSizes } from "@/content/windows";
import { House } from "./Houses";
import styles from "./Pricing.module.css";

const pct = planRules.discountPercent;
// The worked example in the plan box: a two-story house every 6 months
const example = getPackage("two-story")!;
const examplePlan = planPrice(example.price);
// The same for windows, which come one time or quarterly
const windowExample = windowSizes.find((s) => s.id === "two-story")!;
const windowExamplePlan = planPrice(windowExample.price!);

export function Pricing() {
  return (
    <section id="prices" className={styles.pricing} aria-labelledby="prices-title">
      <div className="wrap">
        <header className={styles.head}>
          <h2 id="prices-title">Prices</h2>
          <p>Cleanings: find the house that looks like yours. Gutter guards: we measure, then quote yours.</p>
        </header>

        <h3 className={styles.kind}>Gutter cleaning</h3>
        <ul className={styles.street}>
          {packages.map((p) => (
            <li key={p.id} className={styles[p.shape]}>
              <BookLink packageId={p.id} className={styles.house}>
                <House shape={p.shape} className={styles.svg} />
                <span className={styles.meta}>
                  <span className={styles.name}>{p.name}</span>
                  <span className={styles.price}>
                    {p.isFrom ? (
                      <>
                        <small>from</small> ${p.price}
                      </>
                    ) : (
                      `$${p.price}`
                    )}
                  </span>
                  <span className={styles.planPrice}>
                    {p.isFrom ? "from " : ""}${planPrice(p.price)} on a plan
                  </span>
                  <span className={styles.fits}>{p.fits}</span>
                  <span className={styles.go}>
                    {p.needsQuote ? "Request a quote" : "Book this house"}
                    <span aria-hidden="true"> →</span>
                    <span className="vh">
                      {" "}
                      ({p.name}, {priceLabel(p)})
                    </span>
                  </span>
                </span>
              </BookLink>
            </li>
          ))}
        </ul>

        <div className={styles.under}>
          <p className={styles.includes}>
            <strong>Every price includes</strong> all gutter runs vacuumed out, downspouts cleared and flow-tested, and
            before-and-after photos.
          </p>
          <p className={styles.rinse}>
            <strong>Add a rinse: +${rinse.price}</strong>
            {rinse.regularPrice ? <span className={styles.was}> (normally ${rinse.regularPrice})</span> : null}
            <br />
            {rinse.short}
          </p>
          <p className={styles.terms}>
            {site.policies.payAfter && <>No deposit. You pay after the job, from the invoice. </>}
            Recurring plans are paid a year at a time, up front, after the first cleaning. Split-levels count as two-story.
          </p>
        </div>

        {/* Each button picks that plan in the booking form below and jumps to it. The plan travels
            with the booking, so this works with or without email set up. */}
        <div className={styles.plan} id="plans">
          <h3 className={styles.planHead}>
            <span className={styles.planTag}>{pct}% off</span> every gutter cleaning on a recurring plan
          </h3>
          <p>
            Every 3, 4 or 6 months, or once a year. We recommend every 6 months: a {example.name.toLowerCase()} house is $
            {examplePlan} a cleaning instead of ${example.price}, ${planAnnualTotal(examplePlan, "6-months")} for the year.{" "}
            <strong>You pay for the whole year up front,</strong> in one payment after the first cleaning, and the plan renews
            every year until you cancel. See the{" "}
            <Link href={legalPaths.planTerms} className="textlink">
              Recurring Plan Terms
            </Link>
            .
          </p>
          <BookLink className="btn" plan={recommendedPlan}>
            Set up a plan and save {pct}%
            <span className="arrow" aria-hidden="true">
              →
            </span>
          </BookLink>
          <ul className={styles.planChoices} aria-label="Or pick how often">
            {planFrequencies.map((f) => (
              <li key={f.id}>
                <BookLink className={styles.planChoice} plan={f.id}>
                  {f.label}
                  {f.id === recommendedPlan && <span className={styles.planRec}>· recommended</span>}
                </BookLink>
              </li>
            ))}
          </ul>
        </div>

        <h3 className={`${styles.kind} ${styles.kindWindows}`} id="window-prices">
          Window cleaning <span>exterior</span>
        </h3>
        <ul className={`${styles.street} ${styles.windowStreet}`}>
          {windowSizes.map((s) => (
            <li key={s.id} className={s.price === null ? styles.large : undefined}>
              <BookLink service="window" windowSize={s.id} className={styles.house}>
                <House shape={s.id === "one-story" ? "ranch" : s.id === "two-story" ? "colonial" : "large"} className={styles.svg} />
                <span className={styles.meta}>
                  <span className={styles.name}>{s.name}</span>
                  {s.price === null ? (
                    <span className={`${styles.price} ${styles.priceQuote}`}>Custom quote</span>
                  ) : (
                    <>
                      <span className={styles.price}>${s.price}</span>
                      <span className={styles.planPrice}>${planPrice(s.price)} on a plan</span>
                    </>
                  )}
                  <span className={styles.fits}>{s.fits}</span>
                  <span className={styles.go}>
                    {s.price === null ? "Request a quote" : "Book these windows"}
                    <span aria-hidden="true"> →</span>
                    <span className="vh">
                      {" "}
                      ({s.name}, {s.price === null ? "custom quote" : `$${s.price}`})
                    </span>
                  </span>
                </span>
              </BookLink>
            </li>
          ))}
        </ul>
        <div className={styles.under}>
          <p className={styles.includes}>
            <strong>Every price includes</strong> the outside of the glass: pre-washed, squeegeed, and detailed at the
            edges with lint-free towels.
          </p>
          <p>
            <strong>{windowPolicies.screens}</strong>
          </p>
          <p className={styles.terms}>
            {interior.prices ? null : <>Interior cleaning is by quote for now. </>}
            {site.policies.payAfter && <>No deposit. You pay after the job, from the invoice. </>}
            Recurring plans are paid a year at a time, up front, after the first cleaning.
          </p>
        </div>

        <div className={styles.plan} id="window-plans">
          <h3 className={styles.planHead}>
            <span className={styles.planTag}>{pct}% off</span> every window cleaning on a recurring plan
          </h3>
          <p>
            Quarterly, so every 3 months. A {windowExample.name} is ${windowExamplePlan} a cleaning instead of ${windowExample.price},{" "}
            ${planAnnualTotal(windowExamplePlan, "3-months")} for the year.{" "}
            <strong>You pay for the whole year up front,</strong> in one payment after the first cleaning, and the plan renews
            every year until you cancel. See the{" "}
            <Link href={legalPaths.planTerms} className="textlink">
              Recurring Plan Terms
            </Link>
            .
          </p>
          <BookLink className="btn" windowPlan="3-months">
            Set up a window plan and save {pct}%
            <span className="arrow" aria-hidden="true">
              →
            </span>
          </BookLink>
          <ul className={styles.planChoices} aria-label="Or pick your home size">
            {windowSizes.map((s) => (
              <li key={s.id}>
                <BookLink className={styles.planChoice} windowPlan="3-months" windowSize={s.id}>
                  {s.name}
                  <span className={styles.planRec}>
                    · {s.price === null ? "by quote" : `$${planPrice(s.price)} a cleaning`}
                  </span>
                </BookLink>
              </li>
            ))}
          </ul>
        </div>

        <h3 className={`${styles.kind} ${styles.kindWindows}`} id="guard-prices">
          Gutter guards <span>installed</span>
        </h3>
        <div className={styles.guards}>
          <div className={styles.guardsWhat}>
            <GuardDrawing />
            <p>{guards.what}</p>
          </div>
          <div className={styles.guardsPrice}>
            <p className={styles.freeLine}>
              <strong>Free</strong> full gutter cleaning with every installation
            </p>
            <p className={`${styles.price} ${styles.priceQuote}`}>Custom quote</p>
            <p>
              Jimmy has to measure your gutters to price the guards, so he&rsquo;ll get back to you to set up a date for the quote.
              The gutter cleaning is on us. Booked by itself, it starts at ${startingPrice}.
            </p>
            <BookLink service="guards" className="btn">
              Request a gutter guard quote
              <span className="arrow" aria-hidden="true">
                →
              </span>
            </BookLink>
            <p className={styles.terms}>Nothing is charged when you ask.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
