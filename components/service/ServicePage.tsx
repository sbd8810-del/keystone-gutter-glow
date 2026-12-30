import Link from "next/link";
import { Footer } from "@/components/footer/Footer";
import { MobileNav } from "@/components/nav/MobileNav";
import { Rail } from "@/components/nav/Rail";
import { ServiceMark } from "@/components/ServiceMark";
import { services, type ServiceId } from "@/content/catalog";
import type { NavItem } from "@/content/nav";
import { site } from "@/content/site";
import styles from "./Service.module.css";

// Shared frame for the services, directory and local guides:
// the rail and dock, a breadcrumb, the page's own sections, the footer and its JSON-LD.
// Each page's content is its own; only the frame repeats.

interface ShellProps {
  sections: NavItem[];
  /** Where the rail's and the dock's action button goes, and what it says */
  action: { href: string; label: string };
  jsonLd: object;
  children: React.ReactNode;
}

export function ServiceShell({ sections, action, jsonLd, children }: ShellProps) {
  return (
    <div>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Rail items={sections} endId="__none" endLabel={action.label} homeHref="/" bookHref={action.href} homeLink />
      <MobileNav items={sections} endId="__none" homeHref="/" bookHref={action.href} bookLabel={action.label} />
      <main id="main">{children}</main>
      <Footer onHome={false} />
      <script
        type="application/ld+json"
        // Built from our own content files (lib/schema.ts), so it's safe to inline.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}

type HeroProps = ({ id: ServiceId; crumbs?: never } | {
  id: "all";
  crumbs: { name: string; href: string }[];
}) & {
  title: React.ReactNode;
  titleClassName?: string;
  intro: React.ReactNode;
  /** The buttons under the intro */
  actions: React.ReactNode;
  /** The right-hand column: a rate card, or the guarantee */
  aside: React.ReactNode;
}

export function ServiceHero({ id, crumbs, title, titleClassName, intro, actions, aside }: HeroProps) {
  return (
    <header id="top" className={styles.hero}>
      <div className={`${styles.gutter} gutter-face`} aria-hidden="true" data-gutter-anchor="" />
      <div className={`wrap ${styles.heroGrid}`}>
        <div className={styles.heroCopy}>
          <nav aria-label="Breadcrumb" className={styles.crumbs}>
            <ol>
              <li>
                <Link href="/">Home</Link>
              </li>
              {id === "all" ? crumbs.map(({ name, href }, index) =>
                index === crumbs.length - 1
                  ? <li key={href} aria-current="page">{name}</li>
                  : <li key={href}><Link href={href}>{name}</Link></li>
              ) : <li aria-current="page">{services[id].name}</li>}
            </ol>
          </nav>
          <ServiceMark kind={id} className={styles.mark} />
          <h1 className={[styles.title, titleClassName].filter(Boolean).join(" ")}>{title}</h1>
          <div className={styles.intro}>{intro}</div>
          <div className={styles.actions}>{actions}</div>
        </div>
        <div className={styles.aside}>{aside}</div>
      </div>
    </header>
  );
}

/** The closing band: one more way in, plus the other two services. */
export function ServiceEnd({ id, title, children }: { id: ServiceId; title: string; children: React.ReactNode }) {
  const others = (Object.keys(services) as ServiceId[]).filter((s) => s !== id);
  return (
    <section id="next" className={`${styles.end} on-dark`} aria-labelledby="next-title">
      <div className={`wrap ${styles.endGrid}`}>
        <div>
          <h2 id="next-title">{title}</h2>
          <div className={styles.endActions}>{children}</div>
          <p className={styles.endCall}>
            Rather talk it through? Call or text Jimmy at{" "}
            <a href={site.phone.href} className="textlink">
              {site.phone.display}
            </a>
            .
          </p>
        </div>
        <ul className={styles.others} aria-label="Our other services">
          {others.map((s) => (
            <li key={s}>
              <Link href={services[s].path}>
                <ServiceMark kind={s} className={styles.otherMark} />
                <span>{services[s].name}</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A price list for the hero's right column. */
export function RateCard({
  title,
  rows,
  foot,
}: {
  title: string;
  rows: { name: string; fits?: string; price: string }[];
  foot?: React.ReactNode;
}) {
  return (
    <div className={styles.rates}>
      <h2 className={styles.ratesTitle}>{title}</h2>
      <dl>
        {rows.map((r) => (
          <div key={r.name}>
            <dt>
              {r.name}
              {r.fits && <span>{r.fits}</span>}
            </dt>
            <dd>{r.price}</dd>
          </div>
        ))}
      </dl>
      {foot && <div className={styles.ratesFoot}>{foot}</div>}
    </div>
  );
}
