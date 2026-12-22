"use client";

import { useId, useState } from "react";
import { windowTools, type WindowToolId } from "@/content/windows";
import styles from "./WindowKit.module.css";

// The window side of the equipment section. No motor here: five hand tools laid out on a drop
// cloth. Pick one (buttons, so it works by keyboard and touch) and the drawing picks it out and
// the card says what it does and at which step. Clicking a tool in the drawing does the same.
// The drawing is a plain line drawing, not a photo of Jimmy's own kit.

/** `standalone`: on a page of its own (/window-cleaning) instead of under the gutter tour, so it
 * gets an h2 and none of the divider above it. */
export function WindowKit({ standalone = false }: { standalone?: boolean }) {
  const [on, setOn] = useState<WindowToolId>("squeegee");
  const uid = useId();
  const tool = windowTools.find((t) => t.id === on) ?? windowTools[0]!;
  const Heading = standalone ? "h2" : "h3";
  const CardHeading = standalone ? "h3" : "h4";

  return (
    <div className={`${styles.kit} ${standalone ? styles.standalone : ""}`}>
      <div className={styles.head}>
        <Heading id={`${uid}-title`}>The window kit</Heading>
        <p>No motor on this side. Five hand tools, and what each one is for. Pick one to look at it.</p>
      </div>

      <div className={styles.body}>
        <div className={styles.cloth} data-on={on}>
          <KitDrawing on={on} pick={setOn} />
        </div>

        <div className={styles.side}>
          <ul className={styles.picker} aria-labelledby={`${uid}-title`}>
            {windowTools.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={styles.pick}
                  aria-pressed={on === t.id}
                  aria-controls={`${uid}-card`}
                  onClick={() => setOn(t.id)}
                >
                  {t.name}
                </button>
              </li>
            ))}
          </ul>
          <div id={`${uid}-card`} className={styles.card} aria-live="polite">
            <p className={styles.step}>{tool.step}</p>
            <CardHeading>{tool.name}</CardHeading>
            <p>{tool.body}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const INK = "var(--navy)";

function KitDrawing({ on, pick }: { on: WindowToolId; pick: (id: WindowToolId) => void }) {
  // Mouse and touch convenience only: the buttons beside it are the accessible control.
  const g = (id: WindowToolId) => ({
    "data-tool": id,
    "data-on": on === id || undefined,
    className: styles.tool,
    onClick: () => pick(id),
  });
  return (
    <svg className={styles.svg} viewBox="0 0 560 320" aria-hidden="true" focusable="false">
      {/* drop cloth */}
      <rect x="8" y="8" width="544" height="304" rx="3" fill="#f3f5f6" stroke="var(--alu-2)" strokeWidth="2" strokeDasharray="8 6" />

      {/* 6-gallon rectangular bucket, side view, solution inside */}
      <g {...g("bucket")}>
        <path d="M40 92 H176 L168 236 H48 Z" fill="var(--alu-1)" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M44 128 H172 L169 180 H47 Z" fill="var(--sky-pale)" />
        <path d="M44 128 H172" stroke="var(--sky)" strokeWidth="3" />
        <path d="M36 92 H180" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M58 92 Q108 40 158 92" fill="none" stroke={INK} strokeWidth="2.5" />
        <rect x="94" y="56" width="28" height="7" rx="2" fill="var(--alu-3)" />
        <text x="108" y="214" textAnchor="middle" className={styles.tag}>
          6 gal
        </text>
      </g>

      {/* microfiber mop / scrubber: T-bar with a sleeve */}
      <g {...g("mop")}>
        <rect x="244" y="138" width="10" height="98" fill="var(--alu-3)" stroke={INK} strokeWidth="2" />
        <rect x="204" y="128" width="90" height="12" fill="var(--alu-2)" stroke={INK} strokeWidth="2" />
        <path
          d="M198 96 H300 V128 Q292 136 284 128 Q276 136 268 128 Q260 136 252 128 Q244 136 236 128 Q228 136 220 128 Q212 136 204 128 Q198 132 198 128 Z"
          fill="#e7f4fc"
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M206 104 H292 M206 112 H292 M206 120 H292" stroke="var(--sky)" strokeWidth="1.5" strokeDasharray="3 4" />
      </g>

      {/* squeegee: channel, rubber blade, handle */}
      <g {...g("squeegee")}>
        <rect x="336" y="96" width="140" height="12" fill="var(--alu-2)" stroke={INK} strokeWidth="2.2" />
        <rect x="336" y="108" width="140" height="6" fill="#16202c" />
        <path d="M398 96 L384 58 H414 L404 96 Z" fill="var(--alu-1)" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="382" y="22" width="34" height="38" rx="5" fill={INK} />
        <path d="M388 30 V52 M398 30 V52 M408 30 V52" stroke="#2a4d77" strokeWidth="2" />
      </g>

      {/* huck towels, folded and stacked */}
      <g {...g("towels")}>
        <rect x="366" y="196" width="150" height="22" rx="4" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <rect x="372" y="174" width="140" height="22" rx="4" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <rect x="378" y="152" width="130" height="22" rx="4" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <path d="M382 207 H508 M388 185 H504 M394 163 H500" stroke="var(--sky)" strokeWidth="2" />
      </g>

      {/* aluminum extension pole, laid along the bottom of the cloth */}
      <g {...g("pole")}>
        <rect x="34" y="266" width="492" height="14" rx="3" fill="var(--alu-1)" stroke={INK} strokeWidth="2.2" />
        <path d="M156 266 V280 M278 266 V280 M400 266 V280" stroke={INK} strokeWidth="2" />
        <rect x="150" y="262" width="12" height="22" rx="2" fill="var(--alu-3)" stroke={INK} strokeWidth="1.5" />
        <rect x="272" y="262" width="12" height="22" rx="2" fill="var(--alu-3)" stroke={INK} strokeWidth="1.5" />
        <rect x="394" y="262" width="12" height="22" rx="2" fill="var(--alu-3)" stroke={INK} strokeWidth="1.5" />
        <path d="M510 262 L534 262 L534 284 L510 284" fill="none" stroke={INK} strokeWidth="2.2" />
      </g>
    </svg>
  );
}
