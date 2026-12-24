"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getMetaConsent, globalPrivacyControlOn, META_CONSENT_KEY, META_PIXEL_READY, metaPageAllowed, setMetaConsent, syncMetaPixel, type MetaConsent } from "@/lib/meta-ads";
import styles from "./MetaMeasurement.module.css";

// A visitor may decline without affecting the booking. The privacy page always shows
// the choice again, so consent can be withdrawn without deleting browser data.
export function MetaMeasurement() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const [choice, setChoice] = useState<MetaConsent | null | undefined>(undefined);
  const [gpc, setGpc] = useState(false);
  const [eligible, setEligible] = useState(false);
  const settings = pathname === "/privacy";

  useEffect(() => {
    function refresh() {
      setGpc(globalPrivacyControlOn());
      setChoice(getMetaConsent());
      setEligible(metaPageAllowed(window.location.hostname, window.location.pathname, window.location.search));
      if (syncMetaPixel(true)) window.dispatchEvent(new Event(META_PIXEL_READY));
    }
    refresh();
    function storageChanged(event: StorageEvent) {
      if (event.key === META_CONSENT_KEY || event.key === null) refresh();
    }
    window.addEventListener("storage", storageChanged);
    return () => window.removeEventListener("storage", storageChanged);
  }, [pathname, search]);

  function choose(next: MetaConsent) {
    setChoice(setMetaConsent(next));
    if (syncMetaPixel(true)) window.dispatchEvent(new Event(META_PIXEL_READY));
  }

  if (choice === undefined || (!settings && (!eligible || choice !== null))) return null;

  return (
    <aside id="meta-measurement" className={settings ? styles.settings : styles.banner} aria-label="Optional Meta ad measurement">
      <p className={styles.title}>Optional ad measurement</p>
      <p>
        We use Meta Pixel, with your permission, to see whether Facebook ads lead to bookings.
        Your choice won&rsquo;t affect your booking.{" "}
        {!settings && <Link href="/privacy#meta-measurement">Privacy and settings</Link>}
      </p>
      {gpc ? (
        <p>Your browser&rsquo;s Global Privacy Control is on. Meta measurement is off.</p>
      ) : (
        <div className={styles.actions}>
          <button type="button" aria-pressed={choice === "allow"} onClick={() => choose("allow")}>Allow Meta measurement</button>
          <button type="button" aria-pressed={choice === "deny"} onClick={() => choose("deny")}>Decline Meta measurement</button>
        </div>
      )}
      {settings && !gpc && <p role="status">Current choice: {choice === "allow" ? "Allowed" : choice === "deny" ? "Declined" : "Not set (off)"}</p>}
    </aside>
  );
}
