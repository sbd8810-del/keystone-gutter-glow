-- Keystone Gutter Glow: recurring plans with reserved visits, quotes sent along with a booking, and a
-- record of every email the server sends. Run after 005_services_and_leads.sql. Safe to re-run.
-- Nothing existing is changed or deleted, and an older copy of the site keeps working with it.
--
--   1. plans: one row per recurring plan (gutters, windows, or both). It starts with a booking and
--      lasts until it's cancelled. The site keeps the next 12 months of visits reserved.
--   2. Each reserved visit is an ordinary row in `bookings`, so the daily cap and the calendar count it
--      like any other job. plan_ref says which plan, plan_month how many months after the first visit
--      (0 is the first visit itself).
--   3. create_booking() can start a plan and file a linked quote request in the same transaction, so
--      a booking is never saved without them.
--   4. email_log: one row per email, so nothing is sent twice and a failed one is tried again.
--
-- Jimmy's side, in the Supabase table editor:
--   To cancel a plan:       plans, set status to "cancelled". Every later visit is cancelled and its
--                           day opens up again. The first visit isn't touched.
--   To cancel one visit:    bookings, set its status to "cancelled". The rest of the plan carries on.
--   To move one visit:      bookings, change its service_date.
--   Cancelling a plan's first visit cancels the whole plan.

-- ---------------------------------------------------------------- 1. plans

create table if not exists public.plans (
  ref              text primary key check (ref ~ '^KGP-[A-Z0-9]{5}$'),
  created_at       timestamptz not null default now(),
  -- The booking it starts with. Its customer, address and house are the plan's.
  booking_ref      text not null unique references public.bookings (ref),
  start_date       date not null,
  gutter_frequency text check (gutter_frequency in ('3-months', '4-months', '6-months', '12-months')),
  window_frequency text check (window_frequency in ('3-months')),
  -- Whole dollars for each visit's part, at the plan price
  gutter_dollars   integer check (gutter_dollars >= 0),
  window_dollars   integer check (window_dollars >= 0),
  terms_version    text not null,
  status           text not null default 'active' check (status in ('active', 'cancelled')),
  cancelled_at     timestamptz,
  check (gutter_frequency is not null or window_frequency is not null),
  check ((gutter_frequency is null) = (gutter_dollars is null)),
  check ((window_frequency is null) = (window_dollars is null))
);

alter table public.plans enable row level security;

-- ---------------------------------------------------------------- 2. reserved visits

alter table public.bookings add column if not exists plan_ref text references public.plans (ref);
alter table public.bookings add column if not exists plan_month integer check (plan_month >= 0);

-- One visit per plan and month, cancelled ones included, so a visit Jimmy cancels isn't put back.
create unique index if not exists bookings_one_per_plan_month
  on public.bookings (plan_ref, plan_month)
  where plan_ref is not null;

create or replace function public.plan_cancelled() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    new.cancelled_at := now();
    update public.bookings
       set status = 'cancelled'
     where plan_ref = new.ref
       and plan_month > 0
       and status = 'confirmed'
       and service_date > (now() at time zone 'America/New_York')::date;
  end if;
  return new;
end $$;

drop trigger if exists plans_cancelled on public.plans;
create trigger plans_cancelled before update of status on public.plans
  for each row execute function public.plan_cancelled();

create or replace function public.first_visit_cancelled() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.plan_ref is not null and new.plan_month = 0
     and new.service_date >= (now() at time zone 'America/New_York')::date then
    update public.plans set status = 'cancelled' where ref = new.plan_ref and status = 'active';
  end if;
  return null;
end $$;

drop trigger if exists bookings_first_visit_cancelled on public.bookings;
create trigger bookings_first_visit_cancelled after update of status on public.bookings
  for each row execute function public.first_visit_cancelled();

-- ---------------------------------------------------------------- quotes

-- "quote": window cleaning that needs a price. "guards": gutter guards, on their own or with windows.
-- The frequency they'd like the windows cleaned at, if they said quarterly.
alter table public.leads add column if not exists window_frequency text check (window_frequency in ('3-months'));

-- ---------------------------------------------------------------- 3. create_booking()

create or replace function public.booking_result(b public.bookings, dup boolean) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ok', true, 'duplicate', dup, 'booking', to_jsonb(b),
    'plan', (select to_jsonb(p) from public.plans p where p.booking_ref = b.ref),
    -- Only the request sent with this booking, not one Jimmy linked to it later
    'lead', (select to_jsonb(l) from public.leads l where l.idempotency_key = b.idempotency_key || '-quote')
  )
$$;

create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_row      public.bookings;
  v_key      text := nullif(p->>'idempotency_key', '');
  v_code     text := nullif(p->>'referral_code', '');
  v_plan_ref text := nullif(p->>'plan_ref', '');
  v_plan     jsonb := case when jsonb_typeof(p->'plan') = 'object' then p->'plan' end;
  v_lead     public.leads;
  v_status   text;
  v_referral public.referrals;
  v_services text[];
begin
  if v_key is not null then
    select * into v_row from public.bookings where idempotency_key = v_key;
    if found then
      return public.booking_result(v_row, true);
    end if;
  end if;

  -- A later visit of a plan: only while the plan is active. The lock makes a cancellation at the same
  -- moment wait, and then cancel this visit too.
  if v_plan_ref is not null then
    select status into v_status from public.plans where ref = v_plan_ref for update;
    if v_status is distinct from 'active' then
      return jsonb_build_object('ok', false, 'reason', 'plan_cancelled');
    end if;
  end if;

  if v_code is not null then
    select * into v_referral from public.referrals where code = v_code for update;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'referral_invalid');
    end if;
    if v_referral.booking_ref is not null then
      return jsonb_build_object('ok', false, 'reason', 'referral_used');
    end if;
  end if;

  if (p->>'max_jobs_per_day') is not null then
    perform set_config('kgg.max_jobs_per_day', (p->>'max_jobs_per_day')::integer::text, true);
  end if;

  -- An app that doesn't send `services` (an older deploy) is booking gutters.
  select coalesce(array_agg(s), '{gutter}') into v_services
    from jsonb_array_elements_text(coalesce(p->'services', '["gutter"]'::jsonb)) as s;

  insert into public.bookings (
    ref, service_date, slot_id, package_id, rinse, price_dollars, price_is_estimate,
    customer_name, customer_email, customer_phone, street, city, zip, notes, idempotency_key,
    services, window_size, window_scope, window_price_dollars, screen_note, attribution, channel,
    plan_ref, plan_month
  ) values (
    p->>'ref', (p->>'service_date')::date, p->>'slot_id', nullif(p->>'package_id', ''),
    coalesce((p->>'rinse')::boolean, false), (p->>'price_dollars')::integer,
    coalesce((p->>'price_is_estimate')::boolean, false),
    p->>'customer_name', p->>'customer_email', p->>'customer_phone',
    p->>'street', p->>'city', p->>'zip', coalesce(p->>'notes', ''), v_key,
    v_services, nullif(p->>'window_size', ''), nullif(p->>'window_scope', ''),
    (p->>'window_price_dollars')::integer, coalesce(p->>'screen_note', ''),
    case when jsonb_typeof(p->'attribution') = 'object' then p->'attribution' end, nullif(p->>'channel', ''),
    v_plan_ref, case when v_plan_ref is not null then (p->>'plan_month')::integer end
  )
  returning * into v_row;

  if v_code is not null then
    update public.referrals set booking_ref = v_row.ref, booked_at = now() where code = v_code;
  end if;

  if v_plan is not null then
    v_row := public.add_plan(v_row, v_plan);
  end if;

  if jsonb_typeof(p->'lead') = 'object' then
    v_lead := jsonb_populate_record(null::public.leads, p->'lead');
    insert into public.leads (
      ref, kind, services, package_id, rinse, window_size, window_scope, window_frequency, known_price_dollars,
      customer_name, customer_email, customer_phone, street, city, zip, notes, screen_note, respond_by,
      attribution, channel, idempotency_key, booking_ref
    ) values (
      v_lead.ref, v_lead.kind, v_lead.services, v_lead.package_id, coalesce(v_lead.rinse, false), v_lead.window_size,
      v_lead.window_scope, v_lead.window_frequency, v_lead.known_price_dollars,
      v_lead.customer_name, v_lead.customer_email, v_lead.customer_phone, v_lead.street, v_lead.city, v_lead.zip,
      coalesce(v_lead.notes, ''), coalesce(v_lead.screen_note, ''), v_lead.respond_by,
      v_lead.attribution, v_lead.channel, v_key || '-quote', v_row.ref
    );
  end if;

  return public.booking_result(v_row, false);
exception
  when unique_violation then
    if v_key is not null then
      select * into v_row from public.bookings where idempotency_key = v_key;
      if found then
        return public.booking_result(v_row, true);
      end if;
    end if;
    if sqlerrm like '%bookings_one_per_slot%' then
      return jsonb_build_object('ok', false, 'reason', 'slot_taken');
    end if;
    raise;
  when raise_exception then
    if sqlerrm = 'day_full' then
      return jsonb_build_object('ok', false, 'reason', 'day_full');
    end if;
    raise;
end $$;

-- Starts a plan with this booking, and makes the booking its first visit.
create or replace function public.add_plan(b public.bookings, plan jsonb) returns public.bookings
language plpgsql set search_path = public as $$
declare
  v_row public.bookings;
begin
  insert into public.plans (ref, booking_ref, start_date, gutter_frequency, window_frequency, gutter_dollars, window_dollars, terms_version)
  values (
    plan->>'ref', b.ref, b.service_date, nullif(plan->>'gutter_frequency', ''), nullif(plan->>'window_frequency', ''),
    (plan->>'gutter_dollars')::integer, (plan->>'window_dollars')::integer, plan->>'terms_version'
  );
  update public.bookings set plan_ref = plan->>'ref', plan_month = 0 where ref = b.ref returning * into v_row;
  return v_row;
end $$;

-- "Make it recurring" on the confirmation page: the booking gets its plan, its plan price and its notes
-- together, or not at all. Asking twice gives back the plan it already has.
create or replace function public.start_plan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_row public.bookings;
begin
  select * into v_row from public.bookings where ref = p->>'booking_ref' and status = 'confirmed' for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_row.plan_ref is not null then
    return public.booking_result(v_row, true);
  end if;
  v_row := public.add_plan(v_row, p->'plan');
  update public.bookings
     set price_dollars = (p->>'price_dollars')::integer, notes = p->>'notes'
   where ref = v_row.ref
   returning * into v_row;
  return public.booking_result(v_row, false);
end $$;

-- ---------------------------------------------------------------- 4. emails

create table if not exists public.email_log (
  -- What the email is, e.g. booking:KGG-7F3K2:customer. The same key never sends twice.
  key             text primary key check (length(key) between 3 and 200),
  created_at      timestamptz not null default now(),
  audience        text not null check (audience in ('owner', 'customer')),
  to_address      text not null,
  subject         text not null,
  -- The email itself, kept only until it's delivered to the email provider
  html            text,
  body_text       text,
  reply_to        text,
  -- pending: not sent yet. sent: the provider took it. failed: it didn't, and it's tried again daily.
  -- fallback: it reached Jimmy through FormSubmit instead.
  status          text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'fallback')),
  attempts        integer not null default 0,
  last_attempt_at timestamptz,
  sent_at         timestamptz,
  provider_id     text,
  last_error      text
);

create index if not exists email_log_unsent on public.email_log (created_at) where status in ('pending', 'failed');
create index if not exists email_log_recipient on public.email_log (to_address, created_at);

alter table public.email_log enable row level security;

-- ---------------------------------------------------------------- access

revoke execute on function public.create_booking(jsonb) from public;
revoke execute on function public.start_plan(jsonb) from public;
revoke execute on function public.add_plan(public.bookings, jsonb) from public;
revoke execute on function public.booking_result(public.bookings, boolean) from public;
do $$
begin
  -- Supabase's client-facing roles get nothing. The site reaches these only through the server key.
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.plans, public.email_log from anon, authenticated';
    execute 'revoke execute on function public.create_booking(jsonb), public.start_plan(jsonb), public.add_plan(public.bookings, jsonb), public.booking_result(public.bookings, boolean) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update on public.plans, public.email_log to service_role';
    execute 'grant execute on function public.create_booking(jsonb), public.start_plan(jsonb) to service_role';
  end if;
end $$;
