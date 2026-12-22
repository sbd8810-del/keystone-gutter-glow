import Link from "next/link";
import { services as catalog } from "@/content/catalog";
import { guards } from "@/content/guards";
import { site } from "@/content/site";
import { GuardDrawing } from "./GuardDrawing";
import { GuardForm } from "./GuardForm";
import styles from "./GuardsSection.module.css";

// Gutter guards on the home page: what one is, the free cleaning, that it's a quote, and the request
// form right here. Deliberately no installation steps and no product claims: the brief asks for neither, and
// nothing about the guards themselves has been confirmed yet.

export function GuardsSection() {
  return (
    <section id="guards" className={styles.guards} aria-labelledby="guards-title">
      <div className={`wrap ${styles.grid}`}>
        <div className={styles.copy}>
          <h2 id="guards-title">Get gutter guards, get a free gutter cleaning</h2>
          <p className={styles.lede}>{guards.what}</p>
          <GuardDrawing className={styles.drawing} />
          <ul className={styles.facts}>
            <li>
              <strong className={styles.freeTag}>Free gutter cleaning.</strong> We vacuum your gutters out before the guards go
              on. It&rsquo;s included with every installation.
            </li>
            <li>
              <strong>Measured, then quoted.</strong> Jimmy gets back to you to set up a date, comes out to measure your gutters and
              gives you a quote. Nothing is charged when you send the form.
            </li>
            <li>
              <strong>Rather talk?</strong> Call or text Jimmy at{" "}
              <a href={site.phone.href} className="textlink">
                {site.phone.display}
              </a>
              .
            </li>
          </ul>
          <Link href={catalog.guards.path} className="textlink">
            More about gutter guards
          </Link>
        </div>

        <div className={styles.form}>
          <GuardForm />
        </div>
      </div>
    </section>
  );
}
