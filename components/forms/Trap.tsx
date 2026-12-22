/**
 * The anti-spam trap (lib/spam.ts): a box that only a bot fills in.
 *
 * It must stay out of reach of autofill. `hidden` makes it display:none, and browsers and password
 * managers don't fill fields that aren't displayed. Moving it off screen isn't enough: autofill
 * fills off-screen fields, and ignores autocomplete="off" on address forms. The label and name
 * match nothing autofill knows ("company", "organization", "name", "email" and the like would).
 */
export function Trap({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div hidden aria-hidden="true">
      <label>
        Leave this empty
        <input name="kgg-trap" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}
