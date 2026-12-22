import { Keystone, KeystoneMark } from "@/components/Keystone";
import { Compare } from "@/components/vacuum/Compare";
import { ScoopSection, VacuumSection } from "@/components/vacuum/CrossSection";
import v from "@/components/vacuum/Vacuum.module.css";
import { GuardDrawing } from "@/components/guards/GuardDrawing";
import { guards } from "@/content/guards";
import { guardSteps, gutterSteps, type ProcessStep } from "@/content/process";
import { rinse } from "@/content/pricing";
import { tempered, windowPolicies, windowSteps } from "@/content/windows";
import styles from "./Process.module.css";
import { ProcessSwitch } from "./ProcessSwitch";

// "How it's done", for gutters, windows or gutter guards. The gutter side is the old "We vacuum. They scoop."
// section folded in (its full comparison table now lives on /gutter-cleaning). The window side
// mirrors it: a two-beat line, a drawing with numbered keystones, and the four steps.

export function Process() {
  return (
    <section id="process" className={`${styles.process} on-dark`} aria-labelledby="process-title">
      <div className="wrap">
        <h2 id="process-title" className={styles.title}>
          How the work gets done
        </h2>
        <ProcessSwitch gutter={<GutterPanel />} window={<WindowPanel />} guards={<GuardPanel />} />
      </div>
    </section>
  );
}

export function Steps({ steps }: { steps: ProcessStep[] }) {
  return (
    <ol className={styles.steps}>
      {steps.map((s) => (
        <li key={s.n} data-addon={s.addOn || undefined}>
          <Keystone n={s.n} size={30} fill="var(--sky)" ink="var(--navy-deep)" dashed={s.addOn} />
          <div>
            <h4>{s.title}</h4>
            <p>{s.body}</p>
            {s.note && <p className={styles.note}>{s.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function GutterPanel() {
  return (
    <>
      <h3 className={`${v.slogan} ${styles.slogan}`}>
        <span className={v.we}>We vacuum.</span> <span className={v.they}>They scoop.</span>
      </h3>
      <p className={v.lede}>
        Most gutter cleaning is still a person on a ladder with a scoop. A scoop gets the top layer. The wet, packed stuff
        at the bottom of the trough tends to stay, and some of what comes out ends up in your flower beds. We pull it all
        up a hose instead.
      </p>

      <Compare
        vacuum={
          <figure className={`${v.pane} ${v.paneVac}`} data-pane="vacuum">
            <VacuumSection />
            <figcaption>
              <strong>Ours.</strong> The nozzle sits on the bottom of the trough, so it takes the sludge along with the
              leaves.
            </figcaption>
          </figure>
        }
        scoop={
          <figure className={`${v.pane} ${v.paneScoop}`} data-pane="scoop">
            <ScoopSection />
            <figcaption>
              <strong>By hand.</strong> The bulk comes out. The bottom layer, and anything that slips off the scoop,
              doesn&rsquo;t.
            </figcaption>
          </figure>
        }
      />

      <div className={styles.lower}>
        <Steps steps={gutterSteps} />
        <p className={v.honest}>
          A vacuum isn&rsquo;t magic. Fine grit sticks to the bottom of a gutter, and water is what lifts it. That&rsquo;s
          what the ${rinse.price} rinse is for.
        </p>
      </div>
    </>
  );
}

function GuardPanel() {
  return (
    <>
      <h3 className={`${v.slogan} ${styles.slogan}`}>
        <span className={v.we}>Cleaned free.</span> <span className={`${v.they} ${styles.off}`}>Then covered.</span>
      </h3>
      <p className={v.lede}>{guards.what}</p>
      <div className={styles.guardGrid}>
        <GuardDrawing />
        <Steps steps={guardSteps} />
      </div>
    </>
  );
}

export function WindowPanel() {
  return (
    <>
      <h3 className={`${v.slogan} ${styles.slogan}`}>
        <span className={v.we}>Mop on.</span> <span className={`${v.they} ${styles.off}`}>Squeegee off.</span>
      </h3>
      <p className={v.lede}>
        Traditional window cleaning, done by hand. A microfiber mop puts the solution on, a squeegee takes it off in
        overlapping passes, and a lint-free towel finishes the edges. The numbers on the drawing match the steps.
      </p>

      <div className={styles.windowGrid}>
        <figure className={styles.paneFig}>
          <PaneDrawing />
          <figcaption>A double-hung window halfway through: suds still on the bottom, clean passes above them.</figcaption>
        </figure>
        <div>
          <Steps steps={windowSteps} />
          <ul className={styles.rules}>
            <li>
              <strong>Before any scraping.</strong> {tempered.check}
            </li>
            <li>
              <strong>{windowPolicies.screens}</strong>
            </li>
          </ul>
        </div>
      </div>
    </>
  );
}

const LINE = "#c9d6e2";

/** A double-hung window mid-clean. Keystones 1–4 match the window steps. */
function PaneDrawing() {
  // Squeegee passes on the bottom sash: each band starts a little above where the last one ended.
  const bands = [0, 1, 2].map((i) => ({ y: 232 + i * 28, h: 34 }));
  return (
    <svg className={styles.pane} viewBox="0 0 300 430" role="img" aria-label="Drawing of a window being cleaned">
      <defs>
        <pattern id="suds" width="14" height="12" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.2" fill="#e8f3fb" opacity="0.55" />
          <circle cx="11" cy="9" r="1.5" fill="#e8f3fb" opacity="0.45" />
        </pattern>
      </defs>
      {/* frame */}
      <rect x="22" y="14" width="256" height="404" fill="#1d3e66" stroke={LINE} strokeWidth="2" />
      {/* top sash: already clean */}
      <rect x="38" y="30" width="224" height="170" fill="#2f6496" />
      <path d="M70 180 L150 52 M96 186 L168 70" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" />
      {/* meeting rail */}
      <rect x="30" y="200" width="240" height="22" fill="#1d3e66" stroke={LINE} strokeWidth="1.5" />
      {/* bottom sash: suds everywhere, then the cleared passes on top */}
      <rect x="38" y="222" width="224" height="180" fill="#244f7a" />
      <rect x="38" y="222" width="224" height="180" fill="url(#suds)" />
      {bands.map((b) => (
        <rect key={b.y} x="38" y={b.y - 10} width="224" height={b.h} fill="#2f6496" />
      ))}
      {/* the overlap: each pass starts inside the last one */}
      {bands.slice(1).map((b) => (
        <path key={b.y} d={`M38 ${b.y - 10} H262`} stroke={LINE} strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
      ))}
      {/* the squeegee, mid-pass, and the water it's pushing */}
      <path d="M150 312 Q200 318 262 312" stroke="#e8f3fb" strokeOpacity="0.6" strokeWidth="3" fill="none" />
      <g transform="translate(120 300)">
        <rect x="0" y="0" width="120" height="7" fill={LINE} />
        <rect x="0" y="7" width="120" height="3.5" fill="#0b1726" />
        <rect x="56" y="-26" width="8" height="26" fill="#8fa3b6" />
      </g>
      {/* where the towel goes: the edges and corners */}
      <path d="M38 402 V384 M38 402 H56 M262 402 V384 M262 402 H244" stroke="var(--sky)" strokeWidth="3" />
      {/* keystones matching the four window steps */}
      <KeystoneMark x={84} y={366} n={1} fill="var(--sky)" ink="var(--navy-deep)" />
      <KeystoneMark x={222} y={262} n={2} fill="var(--sky)" ink="var(--navy-deep)" />
      <KeystoneMark x={222} y={110} n={3} fill="var(--sky)" ink="var(--navy-deep)" />
      <KeystoneMark x={262} y={402} n={4} fill="var(--sky)" ink="var(--navy-deep)" />
    </svg>
  );
}
