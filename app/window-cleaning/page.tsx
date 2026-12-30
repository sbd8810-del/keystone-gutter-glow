import { ServiceArea } from "@/components/service/ServiceArea";
import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/faq/Faq";
import { WindowKit } from "@/components/machine/WindowKit";
import process from "@/components/process/Process.module.css";
import { WindowPanel } from "@/components/process/Process";
import styles from "@/components/service/Service.module.css";
import { RateCard, ServiceEnd, ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import { bookingHref, services } from "@/content/catalog";
import { windowFaqs } from "@/content/faqs";
import type { NavItem } from "@/content/nav";
import { planPrice, planRules } from "@/content/plans";
import { site } from "@/content/site";
import { tempered, windowPolicies, windowSizes, windowStartingPrice } from "@/content/windows";
import { serviceJsonLd } from "@/lib/schema";

// /window-cleaning: traditional window cleaning by hand. Prices, the screens and interior rules and
// the tempered-glass check all come from content/windows.ts. Interior has no published price yet,
// so the page says it's by quote and nothing more.

const path = services.window.path;
const priced = windowSizes.filter((s) => s.price !== null);

export const metadata: Metadata = {
  title: "Window Cleaning in Bucks & Montgomery Counties, PA",
  description: `Book exterior window cleaning from $${windowStartingPrice} in Bucks and Montgomery counties and northern Philadelphia. Interior cleaning and large homes by quote.`,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, title: "Window Cleaning in Bucks & Montgomery Counties, PA" },
};

const sections: NavItem[] = [
  { id: "how", label: "How we clean" },
  { id: "before", label: "Before we come" },
  { id: "kit", label: "The window kit" },
  { id: "where", label: "Service area" },
  { id: "faq", label: "Questions" },
];

export default function WindowCleaningPage() {
  const book = bookingHref("window");
  return (
    <ServiceShell sections={sections} action={{ href: book, label: "Book window cleaning" }} jsonLd={serviceJsonLd("window")}>
      <ServiceHero
        id="window"
        title={
          <>
            Window cleaning, <span>by hand.</span>
          </>
        }
        intro={
          <p>
            We wash residential windows in parts of Bucks and Montgomery counties and northern Philadelphia. Each pane is pre-washed with a
            microfiber mop, squeegeed off in overlapping passes and finished at the edges with a lint-free towel. High
            windows get the same tools on an extension pole.
          </p>
        }
        actions={
          <>
            <Link href={book} className="btn btn--sky">
              Book window cleaning
              <span className="arrow" aria-hidden="true">
                →
              </span>
            </Link>
            <Link href={bookingHref("both")} className="textlink">
              Add a gutter cleaning to the visit
            </Link>
          </>
        }
        aside={
          <RateCard
            title="Window cleaning prices, exterior"
            rows={windowSizes.map((s) => ({ name: s.name, fits: s.fits, price: s.price === null ? "Quote" : `$${s.price}` }))}
            foot={
              <>
                <p>
                  Quarterly, every three months, is {planRules.discountPercent}% off every cleaning:{" "}
                  {priced.map((s) => `${s.name} $${planPrice(s.price!)}`).join(", ")}. The year is paid up front after the first one.
                </p>
                <p>Interior cleaning is by quote for now.</p>
                <p>
                  <strong>{windowPolicies.screens}</strong>
                </p>
              </>
            }
          />
        }
      />

      <section id="how" className={`${process.process} on-dark`} aria-labelledby="how-title">
        <div className="wrap">
          <h2 id="how-title" className={process.title}>
            How we clean the windows
          </h2>
          <WindowPanel />
        </div>
      </section>

      <section id="before" className={`${styles.band} ${styles.bandEnamel}`} aria-labelledby="before-title">
        <div className="wrap">
          <h2 id="before-title">Before we come</h2>
          <dl className={styles.facts}>
            <div>
              <dt>Screens</dt>
              <dd>{windowPolicies.screens}</dd>
              <dd>
                If one is stuck or out of reach, the booking form has a box for it: &ldquo;{windowPolicies.screenNoteLabel}&rdquo;
              </dd>
            </div>
            <div>
              <dt>Being home</dt>
              <dd>{windowPolicies.interiorHome}</dd>
              <dd>
                Not sure whether your visit needs you there? Call or text{" "}
                <a href={site.phone.href} className="textlink">
                  {site.phone.display}
                </a>
                .
              </dd>
            </div>
            <div>
              <dt>Before any scraping</dt>
              <dd>{tempered.check}</dd>
            </div>
            <div>
              <dt>Paying</dt>
              <dd>Nothing when you book. An invoice follows once the work is done.</dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="kit" className={styles.band} aria-label="The window kit">
        <div className="wrap">
          <WindowKit standalone />
        </div>
      </section>

      <ServiceArea id="window" />

      <Faq items={windowFaqs} title="Window cleaning questions" />

      <ServiceEnd id="window" title="Book the windows.">
        <Link href={book} className="btn btn--sky">
          Book window cleaning
          <span className="arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <Link href={bookingHref("window", { windows: "large" })} className="textlink">
          Large home? Ask for a quote
        </Link>
      </ServiceEnd>
    </ServiceShell>
  );
}
