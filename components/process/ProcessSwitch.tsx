"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./Process.module.css";

// The big Gutter / Window / Guards switch. It changes this section and nothing else on the page.
// All the panels are rendered on the server, so all the text is in the HTML. Until this hydrates
// (or with JS off) the switch is hidden and they all show, one after the other.

type Mode = "gutter" | "window" | "guards";

const MODES: { id: Mode; label: string; sub: string }[] = [
  { id: "gutter", label: "Gutter cleaning", sub: "Vacuum, then rinse" },
  { id: "window", label: "Window cleaning", sub: "Mop, squeegee, detail" },
  { id: "guards", label: "Gutter guards", sub: "Free cleaning, then covered" },
];

export function ProcessSwitch({ gutter, window: windowPanel, guards }: Record<Mode, React.ReactNode>) {
  const [mode, setMode] = useState<Mode>("gutter");
  const [enhanced, setEnhanced] = useState(false);
  const uid = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  useEffect(() => setEnhanced(true), []);

  function onKey(e: React.KeyboardEvent, i: number) {
    const last = MODES.length - 1;
    let n: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = i === last ? 0 : i + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = i === 0 ? last : i - 1;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = last;
    else return;
    e.preventDefault();
    const next = MODES[n];
    if (!next) return;
    setMode(next.id);
    tabs.current[n]?.focus();
  }

  const panels: Record<Mode, React.ReactNode> = { gutter, window: windowPanel, guards };

  return (
    <div className={styles.switch} data-enhanced={enhanced || undefined} data-mode={mode}>
      <div className={styles.tabs} role="tablist" aria-label="Show the process for">
        <span className={styles.thumb} aria-hidden="true" />
        {MODES.map((m, i) => (
          <button
            key={m.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${m.id}`}
            aria-selected={mode === m.id}
            aria-controls={`${uid}-panel-${m.id}`}
            tabIndex={mode === m.id ? 0 : -1}
            className={styles.tab}
            onClick={() => setMode(m.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className={styles.tabLabel}>{m.label}</span>
            <span className={styles.tabSub}>{m.sub}</span>
          </button>
        ))}
      </div>

      {MODES.map((m) => (
        <div
          key={m.id}
          role={enhanced ? "tabpanel" : undefined}
          id={`${uid}-panel-${m.id}`}
          aria-labelledby={enhanced ? `${uid}-tab-${m.id}` : undefined}
          className={styles.panel}
          data-panel={m.id}
          hidden={enhanced && mode !== m.id}
        >
          {panels[m.id]}
        </div>
      ))}
    </div>
  );
}
