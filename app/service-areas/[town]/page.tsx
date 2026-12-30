import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Faq } from "@/components/faq/Faq";
import { RateCard, ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import styles from "@/components/service/Service.module.css";
import { bookingHref, services } from "@/content/catalog";
import { guards } from "@/content/guards";
import { startingPrice } from "@/content/pricing";
import { townGuides } from "@/content/townGuides";
import { windowPolicies, windowStartingPrice } from "@/content/windows";
import { areaCrumbs, areaJsonLd } from "@/lib/schema";
import local from "../areas.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return townGuides.map(({ slug }) => ({ town: slug }));
}

type Props = { params: Promise<{ town: string }> };

async function getGuide({ params }: Props) {
  const { town } = await params;
  return townGuides.find((g) => g.slug === town) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { title, description, path } = await getGuide(props);
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { type: "website", title, description, url: path },
  };
}

const sections = [
  { id: "local", label: "Around the house" },
  { id: "services", label: "Our services" },
  { id: "faq", label: "Questions" },
];
const book = { href: bookingHref(), label: "Book a cleaning" };
const quote = services.guards.path + "#quote";

// Same real job pairs as the home page. No town was recorded for either job.
const examples = {
  oak: [
    { width: 828, height: 622, src: "/images/oak-leaves-before.webp", alt: "Brown oak leaves filling a front gutter before cleaning" },
    { width: 828, height: 1104, src: "/images/oak-leaves-after.webp", alt: "The exposed aluminum trough after the oak leaves were vacuumed out" },
  ],
  pine: [
    { width: 400, height: 800, src: "/images/gutter-before.jpg", alt: "Pine needles and leaves packed along a gutter run" },
    { width: 400, height: 800, src: "/images/gutter-after.jpg", alt: "The cleared run with a little water along the bottom after vacuuming" },
  ],
};

export default async function TownPage(props: Props) {
  const guide = await getGuide(props);
  return (
    <ServiceShell sections={sections} action={book} jsonLd={areaJsonLd(guide)}>
      <ServiceHero
        id="all"
        crumbs={areaCrumbs(guide)}
        titleClassName={local.townTitle}
        title={<>{guide.headline} <span>in {guide.name}, PA</span></>}
        intro={<><p><strong>Service ZIP{guide.zips.length > 1 && "s"} · {guide.zips.join(", ")}</strong></p><p>{guide.intro}</p></>}
        actions={
          <>
            <Link href={book.href} className="btn btn--sky">{book.label} →</Link>
            <Link href={quote} className="textlink">Get a gutter guard quote</Link>
          </>
        }
        aside={
          <RateCard
            title="One-time service"
            rows={[
              { name: services.gutter.name, fits: "Including downspouts", price: `From $${startingPrice}` },
              { name: services.window.name, fits: "Exterior glass", price: `From $${windowStartingPrice}` },
              { name: services.guards.name, fits: "Measured at your house", price: "Quote" },
            ]}
            foot={<p>Pay after the cleaning. Ask for a quote for a large home or interior windows.</p>}
          />
        }
      />
      <section id="local" className={styles.band}>
        <div className={`wrap ${styles.split}`}>
          <div>
            <h2>{guide.heading}</h2>
            {guide.advice.map((text) => <p key={text}>{text}</p>)}
            <a className="textlink" href={guide.source.url}>{guide.source.label}</a>
          </div>
          <figure className={local.photos}>
            {examples[guide.example].map((photo) => (
              <Image key={photo.src} {...photo} sizes="(max-width: 899px) 45vw, 240px" />
            ))}
            <figcaption>From our work gallery · Before and after vacuuming {guide.example === "oak" ? "oak leaves" : "pine needles"}.</figcaption>
          </figure>
        </div>
      </section>
      <section id="services" className={`${styles.band} ${styles.bandEnamel}`}>
        <div className="wrap">
          <h2>Services in {guide.name}</h2>
          <ul className={`${styles.beats} ${local.services}`}>
            <li>
              <h3><Link className="textlink" href={services.gutter.path}>Gutter cleaning</Link></h3>
              <p>We vacuum each run, clear and test downspouts and send photos when conditions allow.</p>
              <Link className="textlink" href={bookingHref("gutter")}>Book gutters →</Link>
            </li>
            <li>
              <h3><Link className="textlink" href={services.window.path}>Window cleaning</Link></h3>
              <p>We wash and squeegee each pane by hand. {windowPolicies.screens}</p>
              <Link className="textlink" href={bookingHref("window")}>Book windows →</Link>
            </li>
            <li>
              <h3><Link className="textlink" href={services.guards.path}>Gutter guard installation</Link></h3>
              <p>{guards.includedCleaning} Jimmy measures before quoting.</p>
              <Link className="textlink" href={quote}>Request a quote →</Link>
            </li>
          </ul>
        </div>
      </section>
      <Faq items={guide.questions} title="Before you book" />
    </ServiceShell>
  );
}
