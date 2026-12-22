import type { Metadata } from "next";
import Link from "next/link";
import { Booking } from "@/components/booking/Booking";
import { Footer } from "@/components/footer/Footer";
import { MobileNav } from "@/components/nav/MobileNav";
import { Rail } from "@/components/nav/Rail";
import { services } from "@/content/catalog";
import type { NavItem } from "@/content/nav";
import { packages } from "@/content/pricing";
import { site } from "@/content/site";
import { windowPolicies, windowSizes } from "@/content/windows";
import styles from "./booking.module.css";

// /booking: the booking form on its own page, for the service pages and anyone who wants to go
// straight to it. ?service=gutter|window|both|guards preselects (components/BookLink.tsx).

export const metadata: Metadata = {
  title: "Book Gutter or Window Cleaning, or Request a Gutter Guard Quote",
  description: `Book gutter cleaning, window cleaning, or both on one visit in Jamison and around Bucks County, PA. Gutters from $${Math.min(...packages.map((p) => p.price))}, windows from $${Math.min(...windowSizes.flatMap((s) => (s.price ? [s.price] : [])))}. Large homes and gutter guards by quote.`,
  alternates: { canonical: "/booking" },
};

// The form comes first on this page, so the rail only lists what's under it. Its Book button goes
// back up to the form, and the phone dock steps aside while the form is on screen.
const sections: NavItem[] = [{ id: "before", label: "Before we come" }];

export default function BookingPage() {
  return (
    <div>
      <a className="skip" href="#book">
        Skip to booking
      </a>
      <Rail items={sections} endId="book" endLabel="Back to the form" bookHref="#book" homeHref="/" homeLink />
      <MobileNav items={sections} endId="book" homeHref="/" bookLabel="Back to the form" />
      <main id="main" className={styles.page}>
        <Booking page />
        <section id="before" className={styles.before} aria-labelledby="before-title">
          <div className="wrap">
            <h2 id="before-title">Before we come</h2>
            <dl className={styles.facts}>
              <div>
                <dt>Window screens</dt>
                <dd>{windowPolicies.screens} If one won&rsquo;t come out, leave a note in the form and the crew will know ahead of time.</dd>
              </div>
              <div>
                <dt>Being home</dt>
                <dd>
                  Not needed for a gutter cleaning, as long as we can get to the gutters. {windowPolicies.interiorHome}
                </dd>
              </div>
              <div>
                <dt>Paying</dt>
                <dd>Nothing today. An invoice follows once the work is done.</dd>
              </div>
              <div>
                <dt>Moving a visit</dt>
                <dd>
                  Free with {site.policies.freeRescheduleHours} hours&rsquo; notice. Rain, lightning, ice or high wind and we move you at no cost.
                </dd>
              </div>
            </dl>
            <p className={styles.more}>
              More on each service:{" "}
              <Link href={services.gutter.path} className="textlink">
                vacuum gutter cleaning
              </Link>
              ,{" "}
              <Link href={services.window.path} className="textlink">
                hand window cleaning
              </Link>{" "}
              and{" "}
              <Link href={services.guards.path} className="textlink">
                gutter guard installation
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
      <Footer onHome={false} />
    </div>
  );
}
