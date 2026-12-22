"use client";

import type { AnchorHTMLAttributes } from "react";
import type { PlanFrequencyId, WindowFrequencyId } from "@/content/plans";
import type { PackageId } from "@/content/pricing";
import type { WindowSizeId } from "@/content/windows";
import type { ServiceChoice, ServiceId } from "@/content/catalog";
import { BOOK_ID } from "@/content/nav";

export type { ServiceChoice };

export interface BookIntent {
  service?: ServiceChoice | ServiceId[];
  packageId?: PackageId;
  windowSize?: WindowSizeId;
  date?: string;
  slotId?: string;
  /** A recurring plan to preselect in the booking form */
  plan?: PlanFrequencyId;
  /** The same for windows, which only come quarterly */
  windowPlan?: WindowFrequencyId;
}

export const BOOK_EVENT = "kgg:book";

/**
 * A plain anchor to the booking section (so it works with JS off and smooth-scrolls via CSS) that
 * also tells the booking form what to preselect. With `href` it leaves the page instead (the
 * booking page, from the service pages), and the intent travels in the address.
 */
export function BookLink({
  service,
  packageId,
  windowSize,
  date,
  slotId,
  plan,
  windowPlan,
  onClick,
  children,
  href,
  ...rest
}: BookIntent & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={href ?? `#${BOOK_ID}`}
      onClick={(e) => {
        onClick?.(e);
        if (href) return;
        const detail: BookIntent = { service, packageId, windowSize, date, slotId, plan, windowPlan };
        window.dispatchEvent(new CustomEvent<BookIntent>(BOOK_EVENT, { detail }));
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

