"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./Machine.module.css";
import { tours, type Show, type TourId } from "./tours";

// A scroll-driven tour over one drawing of a house and the equipment. The camera glides to each
// chapter's part of it. The stops, labels and what shows at each one are in tours.ts. Labels are HTML
// laid over the drawing, so they stay a readable size at any zoom.
//
//   Wide screens: the chapters scroll in a column, the drawing sticks beside them, and the chapter
//   at the middle of the screen is the one shown.
//   Narrow screens: the drawing and a caption pin to the screen together while you scroll a track
//   behind them. Each chapter swaps into the caption in place, so no text slides under the drawing.
//
// With reduced motion the camera cuts between chapters instead of gliding, and nothing loops.
// The drawing itself (MachineScene) is rendered on the server and passed in, so its code isn't
// shipped to the browser.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Holds each chapter's view, then moves in the middle of the scroll between two chapters */
const ease = (f: number) => {
  const t = clamp01((f - 0.28) / 0.44);
  return t * t * (3 - 2 * t);
};

export function MachineTour({ scene, tour: tourId }: { scene: React.ReactNode; tour: TourId }) {
  const { chapters, labels: LABELS, start } = tours[tourId];
  const N = chapters.length;
  const [active, setActive] = useState(0);
  const tourRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const { camera: CAMERA, leafAt: LEAF_AT, labels: LABELS, show: SHOW } = tours[tourId];
    const N = CAMERA.length;
    const tour = tourRef.current;
    const pin = pinRef.current;
    const stage = stageRef.current;
    const svg = svgRef.current;
    const list = listRef.current;
    if (!tour || !pin || !stage || !svg || !list) return;

    const items = Array.from(list.children) as HTMLElement[];
    const route = svg.querySelector<SVGPathElement>("[data-leaf-path]");
    const leaf = svg.querySelector<SVGGElement>("[data-leaf]");
    const flow = svg.querySelector<SVGPathElement>("[data-flow]");
    const squeegee = svg.querySelector<SVGGElement>("[data-squeegee]");
    const suds = svg.querySelector<SVGRectElement>("[data-suds]");
    if (!route || !leaf || !flow || !squeegee || !suds) return;
    // Parts of the drawing that fade in and out, by the name they have in `Show`
    const parts = Array.from(svg.querySelectorAll<SVGGElement>("[data-part]")).map(
      (el) => [el, el.dataset.part as keyof Show] as const,
    );

    const segLengths = Array.from(
      svg.querySelectorAll<SVGPathElement>("[data-seg]"),
    ).map((p) => p.getTotalLength());
    const starts = segLengths.map((_, i) =>
      segLengths.slice(0, i).reduce((a, b) => a + b, 0),
    );
    const total = route.getTotalLength();
    const leafLen = LEAF_AT.map(([seg, f]) =>
      Math.min(total, starts[seg]! + segLengths[seg]! * f),
    );

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = window.matchMedia("(max-width: 899px)");
    let raf = 0;
    let last = -1;

    // Narrow screens: give the caption the height of the longest chapter, and the drawing the rest.
    const layout = () => {
      if (!narrow.matches) {
        pin.style.removeProperty("--stage-h");
        delete pin.dataset.tight;
        return;
      }
      const pinH = pin.clientHeight;
      const tallest =
        Math.max(
          ...items.map(
            (el) => (el.firstElementChild as HTMLElement).offsetHeight,
          ),
        ) + 16;
      const stageH = Math.round(
        Math.min(pinH * 0.56, Math.max(170, pinH - tallest)),
      );
      pin.style.setProperty("--stage-h", `${stageH}px`);
      // Very short screens: let the caption scroll rather than cut a chapter off
      if (pinH - stageH < tallest) pin.dataset.tight = "";
      else delete pin.dataset.tight;
    };

    const frame = () => {
      raf = 0;
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      if (!W || !H) return;
      const sr = stage.getBoundingClientRect();
      if (sr.bottom < -200 || sr.top > window.innerHeight + 200) return;

      // Which chapter is showing, as a number that runs smoothly from 0 to N - 1.
      let c = 0;
      if (narrow.matches) {
        // Pinned: how far through the scroll track behind the pinned drawing and caption
        const travel = tour.offsetHeight - pin.offsetHeight;
        c =
          travel > 0
            ? clamp01(-tour.getBoundingClientRect().top / travel) * (N - 1)
            : 0;
      } else {
        // Side by side: the chapter whose middle is at the middle of the screen
        const line = window.innerHeight * 0.5;
        const mids = items.map((el) => {
          const r = el.getBoundingClientRect();
          return r.top + Math.min(r.height, window.innerHeight * 0.6) / 2;
        });
        if (line >= mids[N - 1]!) c = N - 1;
        else if (line > mids[0]!) {
          let i = 0;
          while (i < N - 2 && mids[i + 1]! <= line) i++;
          c = i + clamp01((line - mids[i]!) / (mids[i + 1]! - mids[i]!));
        }
      }

      const i0 = Math.floor(c);
      const i1 = Math.min(i0 + 1, N - 1);
      const e = reduce.matches ? Math.round(c - i0) : ease(c - i0);
      const a = CAMERA[i0]!;
      const b = CAMERA[i1]!;

      // Camera: centre moves in a straight line, zoom moves evenly in log space
      const cx = a.cx + (b.cx - a.cx) * e;
      const cy = a.cy + (b.cy - a.cy) * e;
      const bw = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e);
      const bh = Math.exp(Math.log(a.h) + (Math.log(b.h) - Math.log(a.h)) * e);
      // Fit that box to the stage's shape, so the whole box always shows
      const aspect = W / H;
      const vh = bw / bh > aspect ? bw / aspect : bh;
      const vw = vh * aspect;
      const ay = (a.ay ?? 0.5) + ((b.ay ?? 0.5) - (a.ay ?? 0.5)) * e;
      const vx = cx - vw / 2;
      const vy = cy - bh / 2 - (vh - bh) * ay;
      svg.setAttribute(
        "viewBox",
        `${vx.toFixed(2)} ${vy.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`,
      );
      const px = H / vh;

      // The leaf, kept about 18px long at any zoom, pointing the way it's travelling
      const L = leafLen[i0]! + (leafLen[i1]! - leafLen[i0]!) * e;
      const p = route.getPointAtLength(L);
      const q = route.getPointAtLength(Math.min(total, L + 1.5));
      const angle =
        L >= total - 0.5
          ? -20
          : (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
      leaf.setAttribute(
        "transform",
        `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${angle.toFixed(1)}) scale(${(18 / 15 / px).toFixed(4)})`,
      );
      // Debris in the line: small bits a steady size on screen at any zoom
      const gap = 13 / px;
      flow.style.strokeWidth = (3.2 / px).toFixed(3);
      flow.style.strokeDasharray = `0.01 ${gap.toFixed(3)}`;
      flow.style.setProperty("--period", (gap + 0.01).toFixed(3));

      // What shows at this stop. Nothing that's faded out is left to paint.
      const from = SHOW[i0]!;
      const to = SHOW[i1]!;
      const at = (k: keyof Show) => from[k] + (to[k] - from[k]) * e;
      for (const [el, k] of parts) {
        const o = at(k);
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o < 0.01 ? "hidden" : "visible";
      }
      // The squeegee comes down the window as its stop scrolls past, leaving clean glass above it
      if (at("low") > 0.01) {
        const stop = SHOW.findIndex((s) => s.low === 1);
        const y = 1150 + 90 * clamp01((c - stop + 0.35) / 0.7);
        squeegee.setAttribute("transform", `translate(130 ${y.toFixed(1)})`);
        suds.setAttribute("y", y.toFixed(1));
        suds.setAttribute("height", (1304 - y).toFixed(1));
      }
      // Debris only moves through the line once the tour has started at the nozzle
      if (c > 0.5 && at("vac") > 0.5) svg.dataset.running = "";
      else delete svg.dataset.running;

      // Labels: placed over the drawing in screen pixels
      LABELS.forEach((set, ci) =>
        set.forEach((l, li) => {
          const el = labelRefs.current[ci * 8 + li];
          if (!el) return;
          const x = (l.x - vx) * px;
          const y = (l.y - vy) * px + (l.dy ?? 0);
          el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
          // Use the preferred side if it fits, else the roomier one, and slide the text back inside
          // the drawing if it still doesn't fit
          const w = (el.lastElementChild as HTMLElement).offsetWidth + 18;
          const room = { left: x - 6, right: W - x - 6 };
          const side =
            room[l.side] >= w
              ? l.side
              : room.left > room.right
                ? "left"
                : "right";
          el.dataset.side = side;
          const over = w - room[side];
          el.style.setProperty(
            "--nudge",
            over > 0 ? `${side === "right" ? -over : over}px` : "0px",
          );
        }),
      );

      if (barRef.current)
        barRef.current.style.transform = `scaleX(${(c / (N - 1)).toFixed(3)})`;
      const now = Math.round(c);
      if (now !== last) {
        last = now;
        setActive(now);
      }
    };

    const request = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const relayout = () => {
      layout();
      request();
    };
    relayout();
    void document.fonts?.ready.then(relayout);
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", relayout);
    reduce.addEventListener("change", request);
    narrow.addEventListener("change", relayout);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", relayout);
      reduce.removeEventListener("change", request);
      narrow.removeEventListener("change", relayout);
    };
  }, [tourId]);

  return (
    <div
      className={styles.tour}
      ref={tourRef}
      data-tour-track=""
      style={{ "--n": N } as React.CSSProperties}
    >
      {/* With scripts off, show every chapter in a plain column instead of the pinned caption */}
      <noscript>
        <style>{`[data-tour-track],[data-tour-pin]{height:auto!important;position:static!important}[data-tour-chapter]{position:static!important;opacity:1!important;visibility:visible!important;transform:none!important}`}</style>
      </noscript>
      <div className={styles.pin} ref={pinRef} data-tour-pin="">
        <div className={styles.stage} ref={stageRef} aria-hidden="true">
          <svg
            ref={svgRef}
            className={styles.scene}
            viewBox="-60 220 860 1280"
            preserveAspectRatio="xMidYMid meet"
            focusable="false"
          >
            {scene}
          </svg>
          <div className={styles.labels}>
            {LABELS.map((set, ci) =>
              set.map((l, li) => (
                <span
                  key={`${ci}-${li}`}
                  ref={(el) => {
                    labelRefs.current[ci * 8 + li] = el;
                  }}
                  className={styles.label}
                  data-side={l.side}
                  data-on={ci === active || undefined}
                >
                  <span className={styles.dot} />
                  <span className={styles.labelText}>{l.text}</span>
                </span>
              )),
            )}
          </div>
          <p className={styles.counter}>
            <span>{active === 0 ? start : `${active} of ${N - 1}`}</span>
            <span className={styles.bar}>
              <span ref={barRef} />
            </span>
          </p>
        </div>

        <ol className={styles.chapters} ref={listRef}>
          {chapters.map((ch, i) => (
            <li
              key={ch.id}
              className={styles.chapter}
              data-tour-chapter=""
              data-on={i === active || undefined}
            >
              <div className={styles.chapterInner}>
                {i > 0 && (
                  <p className={styles.numRow}>
                    <span className={styles.num}>{i}</span>
                    {ch.service && <span className={styles.svcName}>{ch.service}</span>}
                  </p>
                )}
                <h3 className={styles.title}>{ch.title}</h3>
                <p className={styles.body}>{ch.body}</p>
                <dl className={styles.figs}>
                  {ch.figures.map((f) => (
                    <div key={f.label} className={styles.fig}>
                      <dt>{f.label}</dt>
                      <dd>{f.value}</dd>
                    </div>
                  ))}
                </dl>
                {(ch.byHand || ch.note) && (
                  <p className={styles.byHand}>
                    <strong>{ch.byHand ? "With a ladder and scoop:" : `${ch.note!.lead}:`}</strong> {ch.byHand ?? ch.note!.text}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
