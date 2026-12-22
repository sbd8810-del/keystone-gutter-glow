// The three services, by id. Bookings and requests store these ids, and the organic-job tracking
// (db/migrations/005) counts completed jobs by them.

import { BOOK_ID } from "./nav";

export type ServiceId = "gutter" | "window" | "guards";
/** What can be booked on a day. Gutter guards are always a quote request. */
export type BookableService = "gutter" | "window";

export const serviceIds: ServiceId[] = ["gutter", "window", "guards"];

export const services: Record<ServiceId, { name: string; noun: string; path: string }> = {
  gutter: { name: "Gutter cleaning", noun: "gutter cleaning", path: "/gutter-cleaning" },
  window: { name: "Window cleaning", noun: "window cleaning", path: "/window-cleaning" },
  guards: { name: "Gutter guard installation", noun: "gutter guard installation", path: "/gutter-guards" },
};

/** The booking page. `?service=` preselects any combination: gutter, window, guards, both, or "gutter,guards". */
export const BOOKING_PATH = "/booking";

/** What a link preselects in the booking form: one service, or "both" for gutters and windows. */
export type ServiceChoice = "gutter" | "window" | "both" | "guards";

/** The services in a link's `?service=` value: "both", "guards", "gutter,window,guards"… Unknown ones are dropped. */
export function parseServiceParam(value: string | null | undefined): ServiceId[] {
  const asked = (value ?? "").split(",").flatMap((v) => (v === "both" ? ["gutter", "window"] : [v.trim()]));
  return serviceIds.filter((id) => asked.includes(id));
}

/** The booking page's address for a service: /booking?service=window. Server or client. */
export function bookingHref(service?: ServiceChoice | ServiceId[], extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ ...(service ? { service: String(service) } : {}), ...extra }).toString();
  return `${BOOKING_PATH}${q ? `?${q}` : ""}#${BOOK_ID}`;
}

export function isServiceId(v: unknown): v is ServiceId {
  return v === "gutter" || v === "window" || v === "guards";
}

/** "Gutter cleaning and window cleaning" */
export function serviceList(ids: readonly ServiceId[]): string {
  const names = ids.map((id, i) => (i === 0 ? services[id].name : services[id].noun));
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
