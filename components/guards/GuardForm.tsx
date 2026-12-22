"use client";

import { useId, useRef, useState } from "react";
import { Field } from "@/components/forms/Field";
import { RequestDone, type RequestDelivery } from "@/components/requests/RequestDone";
import { submitRequest, type SavedRequest } from "@/components/requests/api";
import bstyles from "@/components/booking/Booking.module.css";
import { areaPlaces } from "@/content/area";
import { guardGuarantee, guardInterests, type GuardInterestId, quoteVisit } from "@/content/guards";
import { legalPaths } from "@/content/legalPaths";
import { site } from "@/content/site";
import { attributionForSubmit } from "@/lib/attribution/capture";
import { formatPhone, validateContact } from "@/lib/booking/validate";
import { finishDelivery, type Notice } from "@/lib/notify/notice";
import type { RequestErrors } from "@/lib/requests/validate";
import styles from "./GuardForm.module.css";
import { Trap } from "@/components/forms/Trap";

// The gutter guard quote request. Name, address, phone, email and an optional note, plus anything
// else they'd like done. Nothing is booked and no price is promised: Jimmy gets back to them.

interface Draft {
  name: string;
  street: string;
  city: string;
  zip: string;
  phone: string;
  email: string;
  notes: string;
  interests: GuardInterestId[];
  company: string;
}

const EMPTY: Draft = { name: "", street: "", city: "", zip: "", phone: "", email: "", notes: "", interests: [], company: "" };

export function GuardForm({ headingLevel = "h3", title = "Request your gutter guard quote" }: { headingLevel?: "h2" | "h3"; title?: string }) {
  const uid = useId();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<RequestErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState<false | "saving" | "notifying">(false);
  const [done, setDone] = useState<{ request: SavedRequest; delivery: RequestDelivery; notice: Notice | null } | null>(null);
  const attempt = useRef<{ key: string; fingerprint: string } | null>(null);
  const Heading = headingLevel;

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => {
      if (!e[key as keyof RequestErrors]) return e;
      const next = { ...e };
      delete next[key as keyof RequestErrors];
      return next;
    });
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBanner(null);
    const errs = validateContact(draft);
    setErrors(errs);
    // In the order the form shows them
    const firstBad = (["name", "street", "city", "zip", "phone", "email"] as const).find((k) => errs[k]) ?? Object.keys(errs)[0];
    if (firstBad) {
      document.getElementById(`${uid}-${firstBad}`)?.focus();
      return;
    }
    setBusy("saving");
    const body = {
      kind: "guards",
      services: draft.interests,
      name: draft.name,
      street: draft.street,
      city: draft.city,
      zip: draft.zip,
      phone: draft.phone,
      email: draft.email,
      notes: draft.notes,
      company: draft.company,
    };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { key: crypto.randomUUID(), fingerprint };
    const result = await submitRequest({ ...body, idempotencyKey: attempt.current.key, attribution: attributionForSubmit() });
    if (result.kind === "ok") {
      if (result.notice) setBusy("notifying");
      const delivery: RequestDelivery = await finishDelivery(result.owner, result.notice);
      attempt.current = null;
      setBusy(false);
      setDone({ request: result.request, delivery, notice: result.notice });
      return;
    }
    setBusy(false);
    if (result.kind === "invalid") {
      attempt.current = null;
      setErrors(result.errors);
      setBanner("A couple of details need another look.");
      return;
    }
    setBanner(`${result.message} You can also call or text ${site.phone.display}.`);
  }

  if (done) return <RequestDone request={done.request} delivery={done.delivery} notice={done.notice} name={draft.name} titleLevel={headingLevel} />;

  return (
    <form className={styles.form} onSubmit={submit} noValidate aria-labelledby={`${uid}-title`}>
      <Heading id={`${uid}-title`} className={styles.title}>
        {title}
      </Heading>
      <p className={styles.promise}>{guardGuarantee.text}</p>
      <div role="status" aria-live="assertive" className={banner ? bstyles.banner : "vh"}>
        {banner}
      </div>
      <div className={bstyles.form}>
        <Field id={`${uid}-name`} label="Your name" error={errors.name} wide>
          <input autoComplete="name" value={draft.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field id={`${uid}-street`} label="Street address" error={errors.street} wide>
          <input autoComplete="address-line1" value={draft.street} onChange={(e) => set("street", e.target.value)} />
        </Field>
        <Field id={`${uid}-city`} label="Town" error={errors.city}>
          <input autoComplete="address-level2" list={`${uid}-towns`} value={draft.city} onChange={(e) => set("city", e.target.value)} />
        </Field>
        <datalist id={`${uid}-towns`}>
          {areaPlaces.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <Field id={`${uid}-zip`} label="ZIP" error={errors.zip}>
          <input
            autoComplete="postal-code"
            inputMode="numeric"
            maxLength={5}
            value={draft.zip}
            onChange={(e) => set("zip", e.target.value.replace(/\D/g, "").slice(0, 5))}
          />
        </Field>
        <Field id={`${uid}-phone`} label="Phone number" error={errors.phone}>
          <input
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            value={draft.phone}
            onChange={(e) => set("phone", e.target.value)}
            onBlur={(e) => set("phone", formatPhone(e.target.value))}
          />
        </Field>
        <Field id={`${uid}-email`} label="Email" error={errors.email}>
          <input type="email" autoComplete="email" inputMode="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <fieldset className={`${styles.interests} ${bstyles.wide}`}>
          <legend>While we&rsquo;re there, are you also interested in&hellip;</legend>
          {guardInterests.map((i) => (
            <label key={i.id} className={styles.check}>
              <input
                type="checkbox"
                checked={draft.interests.includes(i.id)}
                onChange={(e) =>
                  set("interests", e.target.checked ? [...draft.interests, i.id] : draft.interests.filter((x) => x !== i.id))
                }
              />
              <span>{i.label}</span>
            </label>
          ))}
        </fieldset>
        <Field id={`${uid}-notes`} label="Anything we should know?" optional wide note="Tall trees over the roof, a steep pitch, the best time to call.">
          <textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        <Trap value={draft.company} onChange={(v) => set("company", v)} />
      </div>
      <p className={styles.fine}>
        Jimmy will get back to you {quoteVisit()}. Nothing is charged when you send this. By sending it you agree to our{" "}
        <a href={legalPaths.terms} target="_blank" rel="noopener">
          Terms of Service
        </a>{" "}
        and{" "}
        <a href={legalPaths.privacy} target="_blank" rel="noopener">
          Privacy Policy
        </a>
        , and to calls, texts and emails about your request.
      </p>
      <button type="submit" className="btn btn--wide" disabled={!!busy} aria-busy={!!busy}>
        {busy === "notifying" ? "Sending it to Jimmy…" : busy ? "Saving your request…" : "Send my gutter guard request"}
      </button>
    </form>
  );
}
