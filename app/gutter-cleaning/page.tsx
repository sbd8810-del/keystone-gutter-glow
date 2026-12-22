import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/faq/Faq";
import { Keystone } from "@/components/Keystone";
import styles from "@/components/service/Service.module.css";
import { RateCard, ServiceEnd, ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import { VacuumTour } from "@/components/machine/Machine";
import { HouseCorner } from "@/components/services/HouseCorner";
import { Vacuum } from "@/components/vacuum/Vacuum";
import { areaPlaces, serviceRadius } from "@/content/area";
import { bookingHref, services } from "@/content/catalog";
import { gutterFaqs } from "@/content/faqs";
import type { NavItem } from "@/content/nav";
import { planRules } from "@/content/plans";
import { packages, rinse, startingPrice } from "@/content/pricing";
import { jobParts } from "@/content/services";
import { serviceJsonLd } from "@/lib/schema";

// /gutter-cleaning: vacuum gutter cleaning on its own page, for search and for anyone who wants
// the whole story. Prices, parts and FAQs come from content/, the same as the home page.

const path = services.gutter.path;
const pct = planRules.discountPercent;

export const metadata: Metadata = {
  title: "Vacuum Gutter Cleaning in Jamison & Bucks County, PA",
  description: `Gutter cleaning by vacuum within ${serviceRadius.miles} miles of Jamison, PA. Every run vacuumed from the ground, downspouts cleared and tested, a $${rinse.price} rinse if you want it. From $${startingPrice}, ${pct}% off on a recurring plan. Pay after.`,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, title: "Vacuum gutter cleaning in Bucks County" },
};

const sections: NavItem[] = [
  { id: "included", label: "What’s included" },
  { id: "vacuum", label: "Vacuum, not scoop" },
  { id: "machine", label: "The equipment" },
  { id: "where", label: "Where we clean" },
  { id: "faq", label: "Questions" },
];

/** Some of the better-known places inside the service area, for the area line. */
const towns = ["Jamison", "Warwick", "Doylestown", "Warrington", "Richboro", "Newtown", "Holland", "Warminster", "Chalfont", "Horsham"].filter((t) =>
  areaPlaces.includes(t),
);

export default function GutterCleaningPage() {
  const book = bookingHref("gutter");
  return (
    <ServiceShell sections={sections} action={{ href: book, label: "Book gutter cleaning" }} jsonLd={serviceJsonLd("gutter")}>
      <ServiceHero
        id="gutter"
        title={
          <>
            Gutter cleaning, <span>by vacuum.</span>
          </>
        }
        intro={
          <p>
            We clean gutters in Jamison and around Bucks County from the ground, with a vacuum on a carbon pole. Leaves,
            needles and the wet sludge under them go up a hose into a sealed tank on the cart, not into your beds.
          </p>
        }
        actions={
          <>
            <Link href={book} className="btn btn--sky">
              Book gutter cleaning
              <span className="arrow" aria-hidden="true">
                →
              </span>
            </Link>
            <Link href={bookingHref("both")} className="textlink">
              Add window cleaning to the visit
            </Link>
          </>
        }
        aside={
          <RateCard
            title="Gutter cleaning prices"
            rows={[
              ...packages.map((p) => ({ name: p.name, fits: p.fits, price: `${p.isFrom ? "from " : ""}$${p.price}` })),
              { name: `${rinse.name}, optional`, fits: rinse.short, price: `+$${rinse.price}` },
            ]}
            foot={
              <>
                <p>
                  {pct}% off every cleaning on a recurring plan.{" "}
                  <Link href="/#plans" className="textlink">
                    See the plans
                  </Link>
                </p>
                <p>Nothing to pay until the job&rsquo;s done.</p>
              </>
            }
          />
        }
      />

      <section id="included" className={styles.band} aria-labelledby="included-title">
        <div className="wrap">
          <h2 id="included-title">What&rsquo;s in a gutter cleaning</h2>
          <p className={styles.lede}>
            Three parts on every house, and the rinse if you add it. The numbers on the drawing match the list.
          </p>
          <div className={styles.split}>
            <HouseCorner />
            <ol className={styles.parts}>
              {jobParts.map((p) => (
                <li key={p.n}>
                  <Keystone n={p.n} size={30} dashed={p.addOn} />
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                    {p.note && <p className={styles.note}>{p.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <Vacuum />

      <VacuumTour />

      <section id="where" className={`${styles.band} ${styles.bandEnamel}`} aria-labelledby="where-title">
        <div className={`wrap ${styles.area}`}>
          <div>
            <h2 id="where-title">Where we clean gutters</h2>
          </div>
          <div>
            <p className={styles.lede}>
              Anywhere within {serviceRadius.miles} miles of Jamison, in Pennsylvania. That covers much of Bucks County, eastern
              Montgomery County and the northern part of Philadelphia. We don&rsquo;t work in New
              Jersey.
            </p>
            <ul className={styles.towns} aria-label="Some of the towns we cover">
              {towns.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p>
              <Link href="/#area" className="textlink">
                Check your ZIP code on the map
              </Link>
            </p>
          </div>
        </div>
      </section>

      <Faq items={gutterFaqs} title="Gutter cleaning questions" />

      <ServiceEnd id="gutter" title="Get your gutters vacuumed out.">
        <Link href={book} className="btn btn--sky">
          Book gutter cleaning
          <span className="arrow" aria-hidden="true">
            →
          </span>
        </Link>
        <Link href={bookingHref("both")} className="textlink">
          Gutters and windows, one visit
        </Link>
      </ServiceEnd>
    </ServiceShell>
  );
}
