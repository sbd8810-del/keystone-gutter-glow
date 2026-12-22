import { bookingRules } from "@/content/booking";
import { classify } from "@/lib/attribution/classify";
import { getBookingStore } from "@/lib/booking/store";
import type { LeadRecord } from "@/lib/booking/types";
import { leadNotice } from "@/lib/notify/formsubmit";
import { emailCustomer, notifyOwner, type EmailOutcome, type OwnerDelivery } from "@/lib/notify/outbox";
import { requestEmail } from "@/lib/notify/templates";
import { newLead } from "./lead";
import type { CleanRequest } from "./validate";

// Saves a quote or gutter guard request, then tells Jimmy and acknowledges it to the customer, the same
// way bookings work: nothing is emailed about a request the database didn't keep.

export interface RequestOutcome {
  lead: LeadRecord;
  duplicate: boolean;
  delivery: OwnerDelivery;
  customerEmail: EmailOutcome;
}

export async function createRequest(req: CleanRequest, now = new Date()): Promise<RequestOutcome> {
  const { lead, duplicate } = await getBookingStore().createLead(newLead({ ...req, attribution: classify(req.attribution) }, now));
  const [delivery, customerEmail] = await Promise.all([
    notifyOwner(`request:${lead.ref}`, leadNotice(lead, bookingRules.timeZone)),
    emailCustomer(`request:${lead.ref}`, { to: lead.customer.email, ...requestEmail(lead) }),
  ]);
  return { lead, duplicate, delivery, customerEmail };
}
