import type { Metadata } from "next";
import Link from "next/link";
import { ZipCheck } from "@/components/area/ZipCheck";
import { ServiceHero, ServiceShell } from "@/components/service/ServicePage";
import styles from "@/components/service/Service.module.css";
import { areaCounties, areaPlaces, areaZips, countyName, serviceRadius } from "@/content/area";
import { bookingHref, serviceIds, services } from "@/content/catalog";
import { directoryPath, townGuides } from "@/content/townGuides";
import { areaCrumbs, areaJsonLd } from "@/lib/schema";
import local from "./areas.module.css";

const title = "Gutter & Window Cleaning Service Areas in PA";
const description = `Check our ${areaPlaces.length} towns and eligible ZIPs in Bucks County, Montgomery County and Philadelphia for gutter cleaning, window cleaning and gutter guard installation.`;
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: directoryPath },
  openGraph: { title, description, url: directoryPath, type: "website" },
};

const sections = areaCounties.map((c) => ({ id: c.county.toLowerCase(), label: countyName(c) }));
const action = { href: bookingHref(), label: "Book a cleaning" };

export default function Directory() {
  return (
    <ServiceShell sections={sections} action={action} jsonLd={areaJsonLd()}>
      <ServiceHero
        id="all"
        crumbs={areaCrumbs()}
        title={<>Where we work <span>in Pennsylvania</span></>}
        intro={
          <p>We serve {areaPlaces.length} towns within {serviceRadius.miles} miles of Jamison. Check your home’s ZIP first.
            Some mailing areas, including Philadelphia, are only partly covered.</p>
        }
        actions={<Link href={action.href} className="btn btn--sky">{action.label} →</Link>}
        aside={
          <div className={styles.rates}>
            <ZipCheck bookHref={action.href} />
            <p>Available in every ZIP below</p>
            <ul className={local.links}>
              {serviceIds.map((id) => (
                <li key={id}><Link className="textlink" href={services[id].path}>{services[id].name}</Link></li>
              ))}
            </ul>
          </div>
        }
      />
      {areaCounties.map((county, i) => (
        <section key={county.county} id={county.county.toLowerCase()} className={`${styles.band} ${i % 2 ? styles.bandEnamel : ""}`}>
          <div className="wrap">
            <h2>{countyName(county)}</h2>
            <ul className={local.list}>
              {county.towns.map((name) => {
                const guide = townGuides.find((g) => g.name === name);
                const rows = areaZips.filter((z) => z.name === name);
                const aliases = rows.flatMap((z) => z.aka ?? []);
                return (
                  <li key={name}>
                    <strong>{guide ? <Link className="textlink" href={guide.path} prefetch={false}>{name}</Link> : name}</strong>
                    <span>{rows.map((z) => z.zip).sort().join(", ")}</span>
                    {aliases.length > 0 && <small>Also listed as {aliases.join(", ")}</small>}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ))}
    </ServiceShell>
  );
}
