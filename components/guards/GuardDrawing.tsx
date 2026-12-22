import styles from "./GuardDrawing.module.css";

// What a gutter guard is, in one picture: the end of a gutter without one, full of leaves, and the
// same gutter with one. A general picture, not a drawing of a particular product.

const LEAF = "M0 0C3.5-4.6 11-4.6 15 0 11 4.6 3.5 4.6 0 0Z";
const NAVY = "#0d2a4e";
const SKY = "#3bb0ee";

function Gutter({ guard }: { guard: boolean }) {
  return (
    <svg viewBox="0 0 220 190" aria-hidden="true" focusable="false">
      <rect width="220" height="190" fill="#eaf2f8" />
      {/* rain */}
      <path
        className={styles.rain}
        d={guard ? "M74 6V58M104 6V62M134 6V66" : "M74 6V44M104 6V36M134 6V46"}
        fill="none"
        stroke={SKY}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="7 9"
      />
      {/* the house: fascia board and the edge of the shingles */}
      <rect x="0" y="52" width="38" height="138" fill="#fff" stroke={NAVY} strokeWidth="2" />
      <path d="M0 30L56 54L52 64L0 44Z" fill="#4a545e" stroke={NAVY} strokeWidth="2" strokeLinejoin="round" />
      {/* what's in it */}
      {guard ? (
        <>
          <path d="M46 146H152V154Q152 158 148 158H50Q46 158 46 154Z" fill="#9cd3f1" />
          <path className={styles.rain} d="M80 82V142M104 85V142M128 88V142" fill="none" stroke={SKY} strokeWidth="3" strokeLinecap="round" strokeDasharray="7 9" />
        </>
      ) : (
        <>
          <path d="M44 92Q60 78 78 88T112 80T152 90L154 154Q152 160 146 160H52Q44 160 44 152Z" fill="#3b2c1f" />
          {[
            [48, 88, -14, "#b4652f"],
            [72, 78, 22, "#c8923a"],
            [96, 82, -30, "#d99a3a"],
            [116, 72, 12, "#8a6a2f"],
            [128, 88, -20, "#b4652f"],
            [60, 116, 30, "#6b4a2e"],
            [98, 122, -10, "#8a6a2f"],
          ].map(([x, y, r, c], i) => (
            <path key={i} d={LEAF} transform={`translate(${x} ${y}) rotate(${r}) scale(1.9)`} fill={c as string} stroke="#33251a" strokeWidth="0.7" />
          ))}
          {/* water with nowhere to go */}
          <path d="M160 82Q182 84 184 108V188" fill="none" stroke={SKY} strokeWidth="6" strokeLinecap="round" />
        </>
      )}
      {/* the gutter itself, cut through */}
      <path d="M38 66V156Q38 166 48 166H150Q160 166 160 156V122Q152 112 160 100L170 74H180" fill="none" stroke={NAVY} strokeWidth="9" strokeLinejoin="round" />
      <path d="M38 66V156Q38 166 48 166H150Q160 166 160 156V122Q152 112 160 100L170 74H180" fill="none" stroke="#dfe6eb" strokeWidth="5" strokeLinejoin="round" />
      {guard && (
        <>
          <path d="M42 60L178 73" stroke={NAVY} strokeWidth="11" strokeLinecap="round" />
          <path d="M44 60.2L176 72.8" stroke={SKY} strokeWidth="6" strokeDasharray="6 4" />
          <path d={LEAF} transform="translate(62 50) rotate(-4) scale(1.9)" fill="#d99a3a" stroke="#33251a" strokeWidth="0.7" />
          <path d={LEAF} transform="translate(112 56) rotate(12) scale(1.9)" fill="#b4652f" stroke="#33251a" strokeWidth="0.7" />
        </>
      )}
    </svg>
  );
}

export function GuardDrawing({ className }: { className?: string }) {
  return (
    <div className={`${styles.pair} ${className ?? ""}`} role="img" aria-label="Two gutters cut through. Without a guard, leaves fill the gutter and rain spills over the front. With a guard, leaves sit on top and rain runs in.">
      <figure>
        <Gutter guard={false} />
        <figcaption>Without a guard</figcaption>
      </figure>
      <figure data-guard="">
        <Gutter guard />
        <figcaption>With a guard</figcaption>
      </figure>
    </div>
  );
}
