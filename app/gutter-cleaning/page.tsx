import { ServiceArea } from "@/components/service/ServiceArea";
import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/faq/Faq";
import { Keystone } from "@/components/Keystone";
import styles from "@/components/service/Service.module.css";
import { RateCard, ServiceEnd, ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import { VacuumTour } from "@/components/machine/Machine";
import { HouseCorner } from "@/components/services/HouseCorner";
import { Vacuum } from "@/components/vacuum/Vacuum";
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
  title: "Gutter Cleaning in Bucks & Montgomery Counties, PA",
  description: `Vacuum gutter cleaning from $${startingPrice} in Bucks and Montgomery counties and northern Philadelphia. Downspouts cleared and tested. Book online and pay after.`,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, title: "Gutter Cleaning in Bucks & Montgomery Counties, PA" },
};

const sections: NavItem[] = [
  { id: "included", label: "What’s included" },
  { id: "vacuum", label: "Vacuum, not scoop" },
  { id: "machine", label: "The equipment" },
  { id: "where", label: "Where we clean" },
  { id: "faq", label: "Questions" },
];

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
            We use a pole-mounted vacuum to clean gutters from the ground in parts of Bucks and Montgomery counties and northern Philadelphia. Leaves,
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

      <ServiceArea id="gutter" />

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
