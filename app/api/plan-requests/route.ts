import { getPlanFrequency } from "@/content/plans";
import { site } from "@/content/site";
import { createHash } from "node:crypto";
import { today } from "@/lib/booking/service";
import { planRequestNotice } from "@/lib/notify/formsubmit";
import { emailCustomer, notifyOwner, ownerNoticesOn } from "@/lib/notify/outbox";
import { bookingEmail } from "@/lib/notify/templates";
import { attachPlanToBooking } from "@/lib/plan/attach";
import { parsePlanRequest } from "@/lib/plan/validate";
import { allowRequest, readJson } from "@/lib/rateLimit";
import { isDemoStorage } from "@/lib/storage";
import { trapRefusal } from "@/lib/spam";

// POST /api/plan-requests
// Checks a recurring-plan request and tells Jimmy: the server emails him, or the browser sends `notice`
// through FormSubmit. Without a booking, that email is the only record, so the page only says it worked
// once it's been sent.
//   201 { ok: true, owner, notice, booking? }
//                                       With bookingRef, the plan is added to that booking first
//                                       (lib/plan/attach.ts), its later visits are reserved, and
//                                       `booking` has its new price and those dates.
//   201 { ok: true, demo, booking? }    demo deployment: nothing is sent, and the page says so
//   404/409/422 { error }               the booking can't take the plan (not found, already on one, past)
//   400 { errors }            bad input
//   429 { error }             too many attempts from one address
//   503 { error }             notifications are off on a real deployment

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!allowRequest("plan-requests", request, 20)) {
    return Response.json({ error: "Too many attempts. Wait a minute, or call or text us." }, { status: 429, headers: noStore });
  }

  const body = await readJson(request);
  if (body === undefined) return Response.json({ error: "Expected JSON" }, { status: 400, headers: noStore });

  const parsed = parsePlanRequest(body);
  if (!parsed.ok) {
    if (parsed.spam) return trapRefusal("plan-requests");
    return Response.json({ errors: parsed.errors }, { status: 400, headers: noStore });
  }

  if (!ownerNoticesOn() && !isDemoStorage()) {
    return Response.json(
      { error: `Online plan requests aren't open right now. Call or text ${site.phone.display} and we'll set it up.` },
      { status: 503, headers: noStore },
    );
  }

  const r = parsed.data;
  // Put the plan on the booking it starts with. If the database can't be reached, the request still
  // goes to Jimmy by email, the way plan requests worked before, and he changes the booking by hand.
  let attached: Awaited<ReturnType<typeof attachPlanToBooking>> | null = null;
  if (r.bookingRef) {
    try {
      attached = await attachPlanToBooking({ ref: r.bookingRef, email: r.email, frequencyId: r.frequencyId });
    } catch (err) {
      console.error("[plan-requests] couldn't update the booking", err);
    }
    if (attached && !attached.ok) return Response.json({ error: attached.message }, { status: attached.status, headers: noStore });
  }
  const booking =
    attached?.ok === true
      ? {
          ref: attached.booking.ref,
          priceDollars: attached.booking.priceDollars,
          planLabel: attached.plan.label,
          planFrequencyId: attached.plan.id,
          visits: attached.reserved.visits.map((v) => v.date),
        }
      : undefined;
  if (!ownerNoticesOn()) return Response.json({ ok: true, demo: true, booking }, { status: 201, headers: noStore });

  const notice = planRequestNotice({
    frequency: getPlanFrequency(r.frequencyId)?.label ?? r.frequencyId,
    name: r.name,
    email: r.email,
    phone: r.phone,
    street: r.street,
    city: r.city,
    zip: r.zip,
    notes: r.notes,
    visits: attached?.ok === true ? attached.reserved.visits : undefined,
    missing: attached?.ok === true ? attached.reserved.missing : undefined,
    booking:
      attached?.ok === true
        ? {
            ref: attached.booking.ref,
            date: attached.booking.date,
            priceBefore: attached.priceBefore,
            priceNow: attached.booking.priceDollars,
            firstYear: attached.q.firstYear,
            estimate: attached.booking.priceIsEstimate,
          }
        : undefined,
  });
  // The same request sent again on the same day is the same email.
  const key =
    attached?.ok === true
      ? `booking:${attached.booking.ref}:plan`
      : `plan-request:${today()}:${createHash("sha256").update(JSON.stringify(r)).digest("hex").slice(0, 16)}`;
  const [delivery, customerEmail] = await Promise.all([
    notifyOwner(key, notice),
    attached?.ok === true && attached.record
      ? emailCustomer(key, {
          to: attached.booking.customer.email,
          ...bookingEmail({
            booking: attached.booking,
            plan: attached.record,
            visits: attached.reserved.visits,
            lead: null,
            referralOff: attached.q.referralOff,
            occasion: "plan",
          }),
        })
      : ("off" as const),
  ]);
  return Response.json({ ok: true, ...delivery, customerEmail, booking }, { status: 201, headers: noStore });
}
