import { getPlanFrequency } from "@/content/plans";
import { createBooking } from "@/lib/booking/service";
import { parseBookingRequest } from "@/lib/booking/validate";
import { allowRequest, readJson } from "@/lib/rateLimit";
import { isDemoStorage, StorageUnavailableError } from "@/lib/storage";
import { trapRefusal } from "@/lib/spam";

// POST /api/bookings
// Re-validates everything the form already checked, re-checks the date, then asks the
// store to create the booking atomically. The client's idea of availability is never trusted.
//   201 { booking, owner, notice, customerEmail }
//                                      created (or already created by this same request), with its plan's
//                                      later visits reserved and any quote request filed. `owner` says how
//                                      Jimmy is told; `notice` is his FormSubmit email for the browser to
//                                      send when the server didn't (lib/notify/outbox.ts).
//   400 { errors }                     bad input
//   409 { code, message, day }         slot or day was taken in the meantime (fresh slots included)
//   422 { code, message, day }         the date itself isn't bookable
//   429 { error }                      too many attempts from one address
//   503 { error }                      storage isn't configured (see lib/storage.ts)

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!allowRequest("bookings", request, 40)) {
    return Response.json({ error: "Too many attempts. Wait a minute, or call or text us." }, { status: 429, headers: noStore });
  }

  const body = await readJson(request);
  if (body === undefined) return Response.json({ error: "Expected JSON" }, { status: 400, headers: noStore });

  const parsed = parseBookingRequest(body);
  if (!parsed.ok) {
    if (parsed.spam) return trapRefusal("bookings");
    return Response.json({ errors: parsed.errors }, { status: 400, headers: noStore });
  }

  try {
    const outcome = await createBooking(parsed.data);
    if (!outcome.ok) {
      // A refused referral code has no schedule to show: the browser shows the message.
      if (outcome.status === 410) {
        return Response.json({ code: outcome.code, error: outcome.message }, { status: 410, headers: noStore });
      }
      return Response.json(
        { code: outcome.code, message: outcome.message, day: outcome.day },
        { status: outcome.status, headers: noStore },
      );
    }
    const b = outcome.booking;
    return Response.json(
      {
        booking: {
          ref: b.ref,
          date: b.date,
          slotId: b.slotId,
          services: b.services,
          packageId: b.packageId,
          rinse: b.rinse,
          window: b.window,
          screenNote: b.screenNote,
          priceDollars: b.priceDollars,
          priceIsEstimate: b.priceIsEstimate,
          email: b.customer.email,
          address: b.address,
          planLabel: getPlanFrequency(outcome.plan?.gutterFrequency ?? "")?.label ?? null,
          planFrequencyId: outcome.plan?.gutterFrequency ?? null,
          windowPlanId: outcome.plan?.windowFrequency ?? null,
          planRef: outcome.plan?.ref ?? null,
          visits: outcome.reserved.visits.map((v) => v.date),
          quote: outcome.lead
            ? {
                ref: outcome.lead.ref,
                services: outcome.lead.services,
                window: outcome.lead.window,
                windowFrequency: outcome.lead.windowFrequency,
                respondBy: outcome.lead.respondBy,
              }
            : null,
          referralOff: outcome.referralOff,
          referredBy: outcome.referredBy,
          demo: isDemoStorage(),
        },
        ...outcome.delivery,
        customerEmail: outcome.customerEmail,
      },
      { status: 201, headers: noStore },
    );
  } catch (err) {
    console.error("[bookings] create failed", err);
    const unavailable = err instanceof StorageUnavailableError;
    return Response.json(
      {
        error: unavailable
          ? "Online booking isn't open right now."
          : "Something went wrong on our end, and nothing was booked.",
      },
      { status: unavailable ? 503 : 500, headers: noStore },
    );
  }
}
