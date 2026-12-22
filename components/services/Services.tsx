import Link from "next/link";
import { BookLink } from "@/components/BookLink";
import { ServiceMark } from "@/components/ServiceMark";
import { serviceIds, services as catalog } from "@/content/catalog";
import { guardGuarantee, guards } from "@/content/guards";
import { packages, rinse } from "@/content/pricing";
import { site } from "@/content/site";
import { windowPolicies, windowSizes } from "@/content/windows";
import styles from "./Services.module.css";

// Three services of equal weight, side by side. Each card says in plain words what the service is
// before it says anything else: plenty of people have never heard of a gutter guard.

export function Services() {
  return (
    <section id="services" className={styles.services} aria-labelledby="services-title">
      <div className="wrap">
        <header className={styles.head}>
          <h2 id="services-title">What we do</h2>
          <p>Three services. Get one, two or all three.</p>
        </header>

        <div className={styles.trio}>
          <article className={styles.job} aria-labelledby="svc-gutter">
            <div className={styles.jobHead}>
              <ServiceMark kind="gutter" className={styles.mark} />
              <h3 id="svc-gutter">Gutter cleaning</h3>
              <p className={styles.how}>By vacuum, from the ground</p>
            </div>
            <p className={styles.what}>
              Gutters carry rain off your roof and away from the house. When leaves fill them, water spills over the side
              instead. We vacuum them out so they drain.
            </p>
            <ul className={styles.rates} aria-label="Gutter cleaning prices">
              {packages.map((p) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <span className={styles.rate}>{p.isFrom ? `from $${p.price}` : `$${p.price}`}</span>
                </li>
              ))}
            </ul>
            <p className={styles.gets}>
              Downspouts cleared and flow-tested, with photos when conditions allow. Add a rinse for ${rinse.price}.
            </p>
            <div className={styles.go}>
              <BookLink service="gutter" className="btn">
                Book gutter cleaning
              </BookLink>
              <Link href={catalog.gutter.path} className="textlink">
                How we clean gutters
              </Link>
            </div>
          </article>

          <article className={styles.job} aria-labelledby="svc-window">
            <div className={styles.jobHead}>
              <ServiceMark kind="window" className={styles.mark} />
              <h3 id="svc-window">Window cleaning</h3>
              <p className={styles.how}>By hand, mop and squeegee</p>
            </div>
            <p className={styles.what}>
              We wash the outside of your windows one pane at a time: a soapy mop loosens the dirt, a squeegee takes the
              water off, and a towel dries the edges.
            </p>
            <ul className={styles.rates} aria-label="Window cleaning prices, exterior">
              {windowSizes.map((s) => (
                <li key={s.id}>
                  <span>{s.name}</span>
                  <span className={styles.rate} data-quote={s.price === null || undefined}>
                    {s.price === null ? "Custom quote" : `$${s.price}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className={styles.gets}>
              Interior cleaning is by quote.{" "}
              <strong>{windowPolicies.screens}</strong>
            </p>
            <div className={styles.go}>
              <BookLink service="window" className="btn">
                Book window cleaning
              </BookLink>
              <Link href={catalog.window.path} className="textlink">
                How we clean windows
              </Link>
            </div>
          </article>

          <article className={styles.job} aria-labelledby="svc-guards">
            <div className={styles.jobHead}>
              <ServiceMark kind="guards" className={styles.mark} />
              <h3 id="svc-guards">Gutter guards</h3>
              <p className={styles.how}>With a free gutter cleaning</p>
            </div>
            <p className={styles.what}>{guards.what}</p>
            <ul className={styles.rates} aria-label="What a gutter guard installation costs and includes">
              <li className={styles.free}>
                <span>Full gutter cleaning</span>
                <span className={styles.rate}>Free</span>
              </li>
              <li>
                <span>Guards, installed</span>
                <span className={styles.rate} data-quote>
                  Custom quote
                </span>
              </li>
              <li>
                <span>We reply in</span>
                <span className={styles.rate} data-quote>
                  Under {guardGuarantee.hours} hours
                </span>
              </li>
            </ul>
            <p className={styles.gets}>
              We set up a date to measure your gutters and give you a quote. They&rsquo;re vacuumed out free before the guards go on.
            </p>
            <div className={styles.go}>
              <BookLink service="guards" className="btn">
                Get a gutter guard quote
              </BookLink>
              <Link href={catalog.guards.path} className="textlink">
                About gutter guards
              </Link>
            </div>
          </article>

          <BookLink service={serviceIds} className={styles.both}>
            <ServiceMark kind="all" className={styles.bothMark} />
            <span>
              <strong>Want all three?</strong> One form: pick a day for the cleanings and ask for a gutter guard quote.
            </span>
            <span className={styles.bothGo} aria-hidden="true">
              →
            </span>
          </BookLink>
        </div>

        {site.residentialOnly && (
          <p className={styles.limit}>Houses and townhomes only. We don&rsquo;t take commercial buildings.</p>
        )}
      </div>
    </section>
  );
}
