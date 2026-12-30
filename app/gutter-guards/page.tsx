import { ServiceArea } from "@/components/service/ServiceArea";
import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/faq/Faq";
import { GuardDrawing } from "@/components/guards/GuardDrawing";
import { GuardForm } from "@/components/guards/GuardForm";
import styles from "@/components/service/Service.module.css";
import { ServiceEnd, ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import { services } from "@/content/catalog";
import { guardFaqs } from "@/content/faqs";
import { guardGuarantee, guards } from "@/content/guards";
import type { NavItem } from "@/content/nav";
import { site } from "@/content/site";
import { serviceJsonLd } from "@/lib/schema";

// /gutter-guards: installation by quote. On purpose there are no installation steps, no product
// claims and no prices here (Sam's brief). What it says: a full vacuum gutter cleaning comes with
// every installation, every house is quoted, and the client's 24-hour guarantee, word for word.

const path = services.guards.path;

export const metadata: Metadata = {
  title: "Gutter Guard Installation in Bucks & Montgomery Counties, PA",
  description: `Get a gutter guard quote in Bucks or Montgomery County or northern Philadelphia. We measure at your home and include a full vacuum cleaning with installation.`,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, title: "Gutter Guard Installation in Bucks & Montgomery Counties, PA" },
};

const sections: NavItem[] = [
  { id: "quote-steps", label: "How a quote works" },
  { id: "quote", label: "Request a quote" },
  { id: "where", label: "Service area" },
  { id: "faq", label: "Questions" },
];

export default function GutterGuardsPage() {
  return (
    <ServiceShell sections={sections} action={{ href: "#quote", label: "Request a quote" }} jsonLd={serviceJsonLd("guards")}>
      <ServiceHero
        id="guards"
        title={
          <>
            Gutter guard installation <span>with a free cleaning.</span>
          </>
        }
        intro={
          <>
            <p>
              {guards.what}
            </p>
            <p>
              We install guards on homes in parts of Bucks and Montgomery counties and northern Philadelphia. <strong>{guards.includedCleaning}</strong>
            </p>
            <p>{guards.quoteOnly}</p>
          </>
        }
        actions={
          <>
            <a href="#quote" className="btn btn--sky">
              Request a quote
              <span className="arrow" aria-hidden="true">
                ↓
              </span>
            </a>
            <a href={site.phone.href} className="textlink">
              Or call {site.phone.display}
            </a>
          </>
        }
        aside={
          <div className={styles.rates}>
            <GuardDrawing className={styles.asideDrawing} />
            <h2 className={styles.ratesTitle}>Our 24-hour promise</h2>
            <p className={styles.promise}>{guardGuarantee.text}</p>
            {guardGuarantee.conditions && <p className={styles.ratesFoot}>{guardGuarantee.conditions}</p>}
          </div>
        }
      />

      <section id="quote-steps" className={styles.band} aria-labelledby="quote-steps-title">
        <div className="wrap">
          <h2 id="quote-steps-title">How a quote works</h2>
          <p className={styles.lede}>A request is just that. Nothing is booked or charged when you send it.</p>
          <ol className={styles.beats}>
            <li>
              <h3>You send the request</h3>
              <p>Your address and how to reach you, plus anything we should know about the house.</p>
            </li>
            <li>
              <h3>Jimmy sets up a date</h3>
              <p>He gets back to you to pick a date, then comes out to measure your gutters and give you a quote.</p>
            </li>
            <li>
              <h3>You decide</h3>
              <p>If the price works for you, you pick a day for the installation, and the full gutter cleaning comes free with it. If it
                doesn&rsquo;t, that&rsquo;s the end of it.</p>
            </li>
          </ol>
          <p className={styles.inline}>
            Want the gutters cleaned before then?{" "}
            <Link href={services.gutter.path} className="textlink">
              Vacuum gutter cleaning
            </Link>{" "}
            is booked online at a set price.
          </p>
        </div>
      </section>

      <section id="quote" className={`${styles.band} ${styles.bandEnamel}`} aria-label="Request a gutter guard quote">
        <div className="wrap">
          <div className={styles.formWrap}>
            <GuardForm headingLevel="h2" />
          </div>
        </div>
      </section>

      <ServiceArea id="guards" />

      <Faq items={guardFaqs} title="Gutter guard questions" />

      <ServiceEnd id="guards" title="Get a quote for your house.">
        <a href="#quote" className="btn btn--sky">
          Request a quote
          <span className="arrow" aria-hidden="true">
            ↑
          </span>
        </a>
      </ServiceEnd>
    </ServiceShell>
  );
}
