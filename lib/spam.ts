import { site } from "@/content/site";

// The anti-spam trap on every form: a box nobody can see (components/forms/Trap.tsx). The forms
// send it as `company`, a name kept so pages opened before an update still work.
//
// What went wrong before (fixed 2026-12-20): the box was labelled "Company" and only moved off
// screen, so browser and password-manager autofill filled it with the customer's company. The
// server then threw the submission away and answered "OK": the referral page said "Jimmy has your
// referral" with nothing saved or sent, and the booking form said "Something went wrong" on every
// try. The production referrals table had no rows at all.
//
// Now the box is display:none, which autofill leaves alone. And a filled box is never treated as a
// success: the person is told, with the phone number, and the server log says which form it was
// (no customer details), so a real customer can't be lost without anyone knowing.

export const TRAP_MESSAGE = `We couldn't take this online. Call or text Jimmy at ${site.phone.display} and he'll sort it out by phone.`;

/** The answer for a filled trap: an error the page shows, never a fake success. */
export function trapRefusal(form: string): Response {
  console.warn(`[${form}] refused: the hidden anti-spam box was filled`);
  return Response.json({ error: TRAP_MESSAGE, code: "trap" }, { status: 400, headers: { "Cache-Control": "no-store" } });
}
