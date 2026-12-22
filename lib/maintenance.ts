import { today } from "@/lib/booking/service";
import { getBookingStore } from "@/lib/booking/store";
import { retryEmails } from "@/lib/notify/outbox";
import { reserveVisits } from "@/lib/plan/visits";

// The daily housekeeping, run by /api/keepalive: keeps every active plan's next 12 months reserved, and
// tries again to send emails that failed. Both are safe to run as often as anyone likes: a visit or an
// email that already exists is never made twice.

export async function dailyMaintenance(): Promise<{ plans: number; missing: number; resent: number }> {
  const store = getBookingStore();
  const day = today();
  const plans = await store.activePlans();
  let missing = 0;
  for (const plan of plans) {
    try {
      const first = await store.findBooking(plan.bookingRef);
      if (!first) continue;
      const r = await reserveVisits(plan, first, day);
      if (r.missing.length) {
        missing += r.missing.length;
        console.warn(`[plans] ${plan.ref}: no open day near ${r.missing.join(", ")}`);
      }
    } catch (err) {
      // One plan's trouble doesn't hold up the others.
      console.error(`[plans] ${plan.ref}: couldn't reserve visits`, err);
    }
  }
  return { plans: plans.length, missing, resent: await retryEmails() };
}
