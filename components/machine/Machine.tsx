import { machine } from "@/content/machine";
import styles from "./Machine.module.css";
import { MachineScene } from "./MachineScene";
import { MachineTour } from "./MachineTour";

// The equipment, as a scroll tour over one drawing (tours.ts).
//   Home page: "Why choose Keystone Gutter Glow", all three services with equal room.
//   /gutter-cleaning: the full tour of the vacuum.

const Outro = ({ href }: { href: string }) => (
  <div className={styles.outro}>
    <p>Vacuum figures are the manufacturer&rsquo;s published specs for this machine and pole kit.</p>
    <a href={href} className="btn btn--sky">
      What it costs for your house
      <span className="arrow" aria-hidden="true">
        ↓
      </span>
    </a>
  </div>
);

export function Machine() {
  return (
    <section id="machine" className={styles.machine} aria-labelledby="machine-title">
      <div className="wrap">
        <header className={styles.head}>
          <h2 id="machine-title">Why choose Keystone Gutter Glow</h2>
          <p>
            Because of how we do the work. Gutters are vacuumed, windows are washed by hand, and gutter guards only go on
            after a free cleaning. Here&rsquo;s each one on the same house.
          </p>
        </header>
        <MachineTour tour="home" scene={<MachineScene />} />
        <Outro href="#prices" />
      </div>
    </section>
  );
}

export function VacuumTour() {
  return (
    <section id="machine" className={styles.machine} aria-labelledby="machine-title">
      <div className="wrap">
        <header className={styles.head}>
          <h2 id="machine-title">The vacuum, one leaf at a time</h2>
          <p>
            Jimmy cleans gutters with a {machine.model}, a commercial gutter vacuum built for this job. Here&rsquo;s how it
            works, and what a ladder and scoop leaves behind.
          </p>
        </header>
        <MachineTour tour="vacuum" scene={<MachineScene />} />
        <Outro href="/#prices" />
      </div>
    </section>
  );
}
