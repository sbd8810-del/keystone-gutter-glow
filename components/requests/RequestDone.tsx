"use client";

import { useEffect, useRef, useState } from "react";
import { guardGuarantee } from "@/content/guards";
import { site } from "@/content/site";
import { sendNotice, type Notice } from "@/lib/notify/notice";
import type { SavedRequest } from "./api";
import styles from "./RequestDone.module.css";

// What a customer sees once a quote or gutter guard request is saved. Like the booking
// confirmation, it only says Jimmy has it once FormSubmit has confirmed the email.

export type RequestDelivery = "off" | "sent" | "held" | "failed" | "retrying";

const timeZone = "America/New_York";

export function RequestDone({
  request,
  delivery: first,
  notice,
  name,
  titleLevel = "h3",
}: {
  request: SavedRequest;
  delivery: RequestDelivery;
  notice: Notice | null;
  name: string;
  titleLevel?: "h2" | "h3";
}) {
  const Title = titleLevel;
  const [delivery, setDelivery] = useState(first);
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const resend = async () => {
    if (!notice) return;
    setDelivery("retrying");
    const r = await sendNotice(notice);
    setDelivery(r.ok ? (r.held ? "held" : "sent") : "failed");
  };

  const guards = request.kind === "guards";
  const firstName = name.trim().split(/\s+/)[0] || "there";
  const unsent = delivery === "failed" || delivery === "retrying";
  const by = request.respondBy
    ? new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", hour: "numeric", minute: "2-digit" }).format(new Date(request.respondBy))
    : null;

  return (
    <div className={styles.done} role="region" aria-labelledby="request-done-title">
      <p className={styles.ref}>Request {request.ref}</p>
      <Title id="request-done-title" ref={ref} tabIndex={-1} className={styles.title}>
        {unsent ? "Your request is saved, but Jimmy hasn't been told yet." : `Thanks, ${firstName}. Your request is in.`}
      </Title>
      {request.demo && <p className={styles.demo}>Demo only. This isn&rsquo;t a real request, and nobody was told about it.</p>}
      {unsent ? (
        <div className={styles.unsent} role="alert">
          <p>The email to Jimmy didn&rsquo;t go through.</p>
          {notice && (
            <button type="button" className="btn" onClick={resend} disabled={delivery === "retrying"} aria-busy={delivery === "retrying"}>
              {delivery === "retrying" ? "Sending it to Jimmy…" : "Try sending again"}
            </button>
          )}
          <p className={styles.call}>
            {notice ? "Or call" : "Call"} or text <a href={site.phone.href}>{site.phone.display}</a> and give him the reference, {request.ref}.
          </p>
        </div>
      ) : (
        <>
          <p className={styles.lede}>
            {guards
              ? `Nothing is booked yet. Jimmy will get back to you${by ? ` by ${by}` : ""} with a price for your gutter guards${request.services.includes("window") ? " and windows" : ""}. The full vacuum gutter cleaning comes with the guards.`
              : "Nothing is booked yet. Jimmy will call or text you with a price for your windows, and then you pick a day."}
          </p>
          {guards && <p className={styles.promise}>{guardGuarantee.text}</p>}
        </>
      )}
      {request.customerEmail === "sent" && (
        <p className={styles.lede}>
          We&rsquo;ve emailed a copy to {request.email}. If it isn&rsquo;t there in a few minutes, check your spam folder.
        </p>
      )}
      <p className={styles.foot}>
        Questions in the meantime? Call or text <a href={site.phone.href}>{site.phone.display}</a>.
      </p>
    </div>
  );
}
