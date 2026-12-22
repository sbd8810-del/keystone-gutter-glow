import { getBookingStore } from "@/lib/booking/store";
import { verifyCheck } from "@/lib/notify/check";
import { allowRequest, readJson } from "@/lib/rateLimit";

// POST /api/notices/ack { key, sig }
// The browser calls this after it has sent Jimmy's email through FormSubmit because the server couldn't
// (lib/notify/outbox.ts). It marks that email as delivered, so the daily retry doesn't send a second
// copy. `sig` is made by the server, so nobody can mark any other email as delivered.
//   204   marked (or the signature was wrong, which isn't worth telling anyone)

export const dynamic = "force-dynamic";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!allowRequest("notice-ack", request, 40)) return done();
  const body = (await readJson(request)) as { key?: unknown; sig?: unknown } | undefined;
  if (typeof body?.key !== "string" || typeof body.sig !== "string" || body.key.length > 200) return done();
  if (!verifyCheck("email", body.key, body.sig)) return done();
  try {
    await getBookingStore().updateEmail(body.key, { status: "fallback" });
  } catch (err) {
    console.error("[notices] ack failed", err);
  }
  return done();
}
