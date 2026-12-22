import type { ServiceChoice } from "@/components/BookLink";

// The small drawing for each service: a gutter trough, a window pane, a trough with a guard over
// it, or several of them together. Used on the booking tiles, the hero and the service blocks, so a service looks the same
// everywhere on the site.

export function ServiceMark({ kind, className }: { kind: ServiceChoice | "all"; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 40" aria-hidden="true" focusable="false">
      {(kind === "gutter" || kind === "both" || kind === "guards" || kind === "all") && (
        <g>
          <path d="M4 10 H60 V16 Q60 24 52 24 H12 Q4 24 4 16 Z" fill="var(--alu-1)" stroke="var(--navy)" strokeWidth="1.5" />
          <path d="M10 18 H54" stroke="var(--sky)" strokeWidth="3" strokeLinecap="round" />
          {(kind === "guards" || kind === "all") && <path d="M2 9 H62" stroke="var(--navy)" strokeWidth="2.5" strokeDasharray="2 2" />}
        </g>
      )}
      {(kind === "window" || kind === "both" || kind === "all") && (
        <g transform={kind !== "window" ? "translate(30 18) scale(0.55)" : "translate(14 2)"}>
          <rect x="0" y="0" width="36" height="36" fill="var(--sky-pale)" stroke="var(--navy)" strokeWidth="1.5" />
          <path d="M18 0 V36 M0 18 H36" stroke="var(--navy)" strokeWidth="1.5" />
          <path d="M5 30 L30 5" stroke="#fff" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}
