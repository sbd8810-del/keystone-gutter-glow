import Link from "next/link";
import { BookLink } from "@/components/BookLink";
import { LaurelShrub } from "@/components/botanical/Botanical";
import { ServiceMark } from "@/components/ServiceMark";
import { serviceIds } from "@/content/catalog";
import { planRules, recommendedPlan } from "@/content/plans";
import { startingPrice } from "@/content/pricing";
import { modeLinks } from "@/content/season";
import { windowStartingPrice } from "@/content/windows";
import { GutterStrip } from "./GutterStrip";
import styles from "./Hero.module.css";
import { NextOpening, NextOpeningLine } from "./NextOpening";
import { Rig } from "./Rig";

// The three services get the same weight here: one line of the headline each, and three buttons of the
// same size. All-three-together sits right under them.

export function Hero() {
  const links = modeLinks();
  return (
    <section className={styles.hero} id="top" aria-labelledby="hero-title">
      <GutterStrip />
      <span className={styles.pole} aria-hidden="true" />

      <div className={styles.body}>
        <div className={styles.copy}>
          <h1 id="hero-title" className={styles.title}>
            <span className={styles.where}>Gutter cleaning, window cleaning and gutter guards near Jamison, PA, in Bucks, Montgomery and Philadelphia counties</span>
            <span>Gutters by vacuum.</span> <span className={styles.titleVac}>Windows by hand.</span>{" "}
            <span>Guards on top.</span>
          </h1>
          <p className={styles.lede}>
            Leaves and sludge go up a hose into a sealed tank, not into your flower beds. Glass gets a mop, a squeegee
            and a towel. Gutter guards cover your gutters to keep leaves out, and come with a free gutter cleaning.
          </p>

          <div className={styles.trio}>
            <BookLink service="gutter" className={styles.svc}>
              <ServiceMark kind="gutter" className={styles.svcMark} />
              <span className={styles.svcName}>Gutter cleaning</span>
              <span className={styles.svcFrom}>from ${startingPrice}</span>
              <span className={styles.svcDo}>
                <span>Book a day</span>
                <span aria-hidden="true"> →</span>
              </span>
            </BookLink>
            <BookLink service="window" className={styles.svc}>
              <ServiceMark kind="window" className={styles.svcMark} />
              <span className={styles.svcName}>Window cleaning</span>
              <span className={styles.svcFrom}>from ${windowStartingPrice}</span>
              <span className={styles.svcDo}>
                <span>Book a day</span>
                <span aria-hidden="true"> →</span>
              </span>
            </BookLink>
            <BookLink service="guards" className={styles.svc}>
              <ServiceMark kind="guards" className={styles.svcMark} />
              <span className={styles.svcName}>Gutter guards</span>
              <span className={styles.svcFrom}>+ free cleaning</span>
              <span className={styles.svcDo}>
                <span>Get a quote</span>
                <span aria-hidden="true"> →</span>
              </span>
            </BookLink>
          </div>
          <p className={styles.also}>
            <BookLink service={serviceIds} className={styles.alsoLink}>
              Want all three? Ask for them together<span aria-hidden="true"> →</span>
            </BookLink>
          </p>
          <p className={styles.fine}>Nothing to pay until the job&rsquo;s done.</p>

          {/* Picks the recommended plan in the booking form and jumps there */}
          <BookLink plan={recommendedPlan} className={styles.deal}>
            <span className={styles.dealTag}>{planRules.discountPercent}% off</span>
            <span className={styles.dealText}>
              every cleaning on a recurring plan<span aria-hidden="true"> →</span>
            </span>
          </BookLink>
          <NextOpeningLine />
          {links && (
            <p className={styles.more}>
              <Link href={links.firewoodHref} prefetch={false} className="btn btn--fire">
                We also deliver firewood
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </p>
          )}
        </div>

        <div className={styles.side}>
          <NextOpening />
        </div>
      </div>

      <Rig />

      {/* The flower bed the debris doesn't land in */}
      <svg className={styles.bed} viewBox="-92 -100 250 102" aria-hidden="true" focusable="false">
        <LaurelShrub />
        <LaurelShrub x={92} s={0.72} />
      </svg>
    </section>
  );
}
