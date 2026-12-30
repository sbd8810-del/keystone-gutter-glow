import Link from "next/link";
import { serviceRadius } from "@/content/area";
import type { ServiceId } from "@/content/catalog";
import { getSiteMode } from "@/content/season";
import { directoryPath, townGuides } from "@/content/townGuides";
import styles from "./Service.module.css";

// Link each service to guides that answer a related question. The directory carries the full list.
const coverage = {
  gutter: {
    title: "Where we clean gutters",
    detail: "Water spilling over one corner? Tell us where it happens. We clear and test the downspouts as part of the cleaning. A detached pipe or a leaking seam needs a repair contractor.",
    towns: ["Doylestown", "Jamison", "Hatfield", "Feasterville-Trevose"],
  },
  window: {
    title: "Window cleaning near you",
    detail: "For a two-floor townhome, select the two-story window size, even if you choose townhome for the gutters. If you have three floors or unusually extensive glass, request a quote first.",
    towns: ["Hatboro", "Warrington", "Hatfield"],
  },
  guards: {
    title: "Where we measure for guards",
    detail: "Guard installation covers existing gutters. If you need new gutters or repairs, contact a gutter replacement or repair contractor first. If you just need leaves removed, you can book a cleaning on its own.",
    towns: ["Warminster", "Chalfont", "Doylestown"],
  },
};

export function ServiceArea({ id }: { id: ServiceId }) {
  const info = coverage[id];
  const guides = townGuides.filter((g) => info.towns.includes(g.name));
  return (
    <section id="where" className={`${styles.band} ${styles.bandEnamel}`} aria-labelledby="where-title">
      <div className={`wrap ${styles.area}`}>
        <div>
          <h2 id="where-title">{info.title}</h2>
          <p>{info.detail}</p>
        </div>
        <div>
          <p className={styles.lede}>
            Our {serviceRadius.miles}-mile service area around Jamison includes parts of Bucks County,
            Montgomery County and northern Philadelphia. Check the ZIP for the house, especially near the edge.
          </p>
          <ul className={styles.towns} aria-label="Local homeowner guides">
            {guides.map((g) => (
              <li key={g.slug}><Link href={g.path} prefetch={false} className="textlink">{g.name}</Link></li>
            ))}
          </ul>
          <p><Link href={directoryPath} className="textlink">All towns and eligible ZIP codes</Link></p>
          <Link href={getSiteMode() === "firewood" ? "/gutters#area" : "/#area"} className="textlink">View the service map</Link>
        </div>
      </div>
    </section>
  );
}
