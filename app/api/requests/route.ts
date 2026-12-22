import { createRequest } from "@/lib/requests/service";
import { parseRequest } from "@/lib/requests/validate";
import { allowRequest, readJson } from "@/lib/rateLimit";
import { isDemoStorage, StorageUnavailableError } from "@/lib/storage";
import { trapRefusal } from "@/lib/spam";

// POST /api/requests: a window cleaning quote request, or a gutter guard request.
// Nothing is booked on a day, and no price is confirmed. The request is saved first. `owner` says how
// Jimmy is told; `notice` is his FormSubmit email for the browser to send when the server didn't.
//   201 { request, owner, notice, customerEmail }   saved (or already saved by this same request)
//   400 { errors }            bad input
//   429 { error }             too many attempts from one address
//   503 { error }             storage isn't configured

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!allowRequest("requests", request, 20)) {
    return Response.json({ error: "Too many attempts. Wait a minute, or call or text us." }, { status: 429, headers: noStore });
  }
  const body = await readJson(request);
  if (body === undefined) return Response.json({ error: "Expected JSON" }, { status: 400, headers: noStore });

  const parsed = parseRequest(body);
  if (!parsed.ok) {
    if (parsed.spam) return trapRefusal("requests");
    return Response.json({ errors: parsed.errors }, { status: 400, headers: noStore });
  }

  try {
    const { lead, delivery, customerEmail } = await createRequest(parsed.data);
    return Response.json(
      {
        request: {
          ref: lead.ref,
          kind: lead.kind,
          services: lead.services,
          respondBy: lead.respondBy,
          email: lead.customer.email,
          demo: isDemoStorage(),
        },
        ...delivery,
        customerEmail,
      },
      { status: 201, headers: noStore },
    );
  } catch (err) {
    console.error("[requests] create failed", err);
    const unavailable = err instanceof StorageUnavailableError;
    return Response.json(
      {
        error: unavailable
          ? "Online requests aren't open right now."
          : "Something went wrong on our end, and your request wasn't saved.",
      },
      { status: unavailable ? 503 : 500, headers: noStore },
    );
  }
}
