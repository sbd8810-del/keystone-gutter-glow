import { attributionDays } from "@/content/attribution";
import { type AttributionInput, isArrival, type Touch, touchFrom } from "./classify";

// Remembers, in this browser only, how the visitor first arrived and how they most recently arrived.
// Nothing is sent anywhere until they submit a booking or a request, and then only with it. No
// cookies, no ids, no third parties: the host name of the referring site, the landing path and any
// utm_ tags. The privacy policy describes it.

const KEY = "kgg:arrival";
let memory: AttributionInput | null = null;

function read(): AttributionInput | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AttributionInput;
    if (parsed?.v !== 1 || !parsed.first?.at) return null;
    const age = Date.now() - Date.parse(parsed.first.at);
    return age >= 0 && age < attributionDays * 86_400_000 ? parsed : null;
  } catch {
    return null;
  }
}

function write(a: AttributionInput) {
  memory = a;
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    // Storage blocked (private mode, settings): this page keeps its own copy for the visit.
  }
}

/** Runs once per page load. A page change inside the site never counts as a new arrival. */
export function recordVisit() {
  const touch: Touch = touchFrom(window.location.href, document.referrer);
  const stored = read() ?? memory;
  if (!stored) write({ v: 1, first: touch, last: touch });
  else if (isArrival(touch)) write({ ...stored, last: touch });
  else memory = stored;
}

/** What goes with a form submission. */
export function attributionForSubmit(): AttributionInput | null {
  return read() ?? memory;
}
