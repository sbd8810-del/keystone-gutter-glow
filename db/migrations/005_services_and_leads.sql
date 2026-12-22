-- Keystone Gutter Glow: window cleaning, quote and gutter guard requests, and where inquiries come
-- from. Run after 004_referrals.sql. Safe to re-run. Nothing existing is changed or deleted: every
-- booking already in the table stays a gutter-cleaning booking.
--
--   1. bookings: a booking can be gutter cleaning, window cleaning, or both on the same visit.
--      `services` says which. package_id is only set when gutters are in it, and the window columns
--      only when windows are. price_dollars stays the visit's total; window_price_dollars is the
--      window part of it. The daily cap still counts visits, whatever is in them.
--   2. leads: requests that can't be booked on a day. "quote": window cleaning that needs a quote
--      (a large home, or interior while its price isn't confirmed). "guards": gutter guard installation.
--   3. Where each inquiry came from (`attribution`, `channel`), worked out by the server.
--   4. Columns Jimmy fills in after the work, and two read-only views that answer "has the expanded
--      site brought in a real organic job for each service yet?" (README, "Organic jobs").
--
-- Jimmy's side, in the Supabase table editor (bookings and leads alike):
--   completed_services   the services actually done, e.g. {gutter,window}. Leave empty until done.
--   paid_in_full_at      when the customer finished paying. Leave empty while anything is owed.
--   exclude_reason       spam, test, duplicate, paid_ad or other: keeps a row out of the count.
-- leads only:
--   responded_at         when Jimmy got back to them (the 24-hour guarantee is measured against respond_by)
--   quoted_dollars       the price he quoted
--   booking_ref          the booking, if the request was later booked online
-- And once, on launch day: update booking_settings set expansion_launched_at = now();

-- ---------------------------------------------------------------- 1. bookings

alter table public.bookings alter column package_id drop not null;
alter table public.bookings drop constraint if exists bookings_package_id_check;
alter table public.bookings add constraint bookings_package_id_check
  check (package_id is null or package_id in ('one-story', 'townhome', 'two-story', 'large'));

alter table public.bookings add column if not exists services text[] not null default '{gutter}';
alter table public.bookings add column if not exists window_size text;
alter table public.bookings add column if not exists window_scope text;
alter table public.bookings add column if not exists window_price_dollars integer;
alter table public.bookings add column if not exists screen_note text not null default '';
alter table public.bookings add column if not exists attribution jsonb;
alter table public.bookings add column if not exists channel text;
alter table public.bookings add column if not exists completed_services text[];
alter table public.bookings add column if not exists paid_in_full_at timestamptz;
alter table public.bookings add column if not exists exclude_reason text;

alter table public.bookings drop constraint if exists bookings_services_check;
alter table public.bookings add constraint bookings_services_check check (
  cardinality(services) between 1 and 2
  and services <@ array['gutter', 'window']::text[]
  -- gutters booked <=> a house package; windows booked <=> size, scope and price
  and (('gutter' = any (services)) = (package_id is not null))
  and (('window' = any (services)) = (window_size is not null and window_scope is not null and window_price_dollars is not null))
);
alter table public.bookings drop constraint if exists bookings_window_check;
alter table public.bookings add constraint bookings_window_check check (
  (window_size is null or window_size in ('one-story', 'two-story'))
  and (window_scope is null or window_scope in ('exterior', 'interior'))
  and (window_price_dollars is null or window_price_dollars >= 0)
);
alter table public.bookings drop constraint if exists bookings_outcome_check;
alter table public.bookings add constraint bookings_outcome_check check (
  (completed_services is null or completed_services <@ array['gutter', 'window', 'guards']::text[])
  and (exclude_reason is null or exclude_reason in ('spam', 'test', 'duplicate', 'paid_ad', 'other'))
);

alter table public.booking_settings add column if not exists expansion_launched_at timestamptz;

-- create_booking() learns the new columns. Everything else is as in 004.
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_row      public.bookings;
  v_key      text := nullif(p->>'idempotency_key', '');
  v_code     text := nullif(p->>'referral_code', '');
  v_referral public.referrals;
  v_services text[];
begin
  if v_key is not null then
    select * into v_row from public.bookings where idempotency_key = v_key;
    if found then
      return jsonb_build_object('ok', true, 'duplicate', true, 'booking', to_jsonb(v_row));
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
    services, window_size, window_scope, window_price_dollars, screen_note, attribution, channel
  ) values (
    p->>'ref', (p->>'service_date')::date, p->>'slot_id', nullif(p->>'package_id', ''),
    coalesce((p->>'rinse')::boolean, false), (p->>'price_dollars')::integer,
    coalesce((p->>'price_is_estimate')::boolean, false),
    p->>'customer_name', p->>'customer_email', p->>'customer_phone',
    p->>'street', p->>'city', p->>'zip', coalesce(p->>'notes', ''), v_key,
    v_services, nullif(p->>'window_size', ''), nullif(p->>'window_scope', ''),
    (p->>'window_price_dollars')::integer, coalesce(p->>'screen_note', ''),
    case when jsonb_typeof(p->'attribution') = 'object' then p->'attribution' end, nullif(p->>'channel', '')
  )
  returning * into v_row;

  if v_code is not null then
    update public.referrals set booking_ref = v_row.ref, booked_at = now() where code = v_code;
  end if;

  return jsonb_build_object('ok', true, 'booking', to_jsonb(v_row));
exception
  when unique_violation then
    if v_key is not null then
      select * into v_row from public.bookings where idempotency_key = v_key;
      if found then
        return jsonb_build_object('ok', true, 'duplicate', true, 'booking', to_jsonb(v_row));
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

revoke execute on function public.create_booking(jsonb) from public;

-- ---------------------------------------------------------------- 2. leads

create table if not exists public.leads (
  id                  uuid primary key default gen_random_uuid(),
  ref                 text not null unique check (ref ~ '^KGR-[A-Z0-9]{5}$'),
  created_at          timestamptz not null default now(),
  kind                text not null check (kind in ('quote', 'guards')),
  services            text[] not null
                      check (cardinality(services) between 1 and 3 and services <@ array['gutter', 'window', 'guards']::text[]),
  package_id          text check (package_id in ('one-story', 'townhome', 'two-story', 'large')),
  rinse               boolean not null default false,
  window_size         text check (window_size in ('one-story', 'two-story', 'large')),
  window_scope        text check (window_scope in ('exterior', 'interior')),
  -- The part of the job with a published price (gutters, say), when there is one. Never a quote.
  known_price_dollars integer check (known_price_dollars >= 0),
  customer_name       text not null,
  customer_email      text not null,
  customer_phone      text not null,
  street              text not null,
  city                text not null,
  zip                 text not null,
  notes               text not null default '',
  screen_note         text not null default '',
  -- Gutter guards: when the 24-hour reply is due
  respond_by          timestamptz,
  attribution         jsonb,
  channel             text,
  idempotency_key     text unique,
  -- Jimmy's side
  responded_at        timestamptz,
  quoted_dollars      integer check (quoted_dollars >= 0),
  booking_ref         text references public.bookings (ref),
  completed_services  text[] check (completed_services <@ array['gutter', 'window', 'guards']::text[]),
  paid_in_full_at     timestamptz,
  exclude_reason      text check (exclude_reason in ('spam', 'test', 'duplicate', 'paid_ad', 'other')),
  check (kind <> 'guards' or 'guards' = any (services)),
  check (kind <> 'quote' or ('window' = any (services) and window_size is not null and window_scope is not null))
);

create index if not exists leads_by_created on public.leads (created_at);

alter table public.leads enable row level security;

-- ---------------------------------------------------------------- 4. organic jobs

-- Every completed, fully paid service from an inquiry the expanded site sent, made after launch,
-- from an unpaid source, and not excluded. One row per service per job. The channel list must match
-- content/attribution.ts `organicChannels`.
create or replace view public.organic_jobs with (security_invoker = true) as
  select 'booking'::text as source, b.ref, b.created_at, b.customer_phone, b.channel, s.service, b.paid_in_full_at
    from public.bookings b
    cross join lateral unnest(b.completed_services) as s (service)
   where b.status = 'confirmed'
     and b.attribution->>'site' = '2026-12-expansion'
     and b.channel = any (array['organic_search', 'ai_assistant', 'organic_social', 'web_referral'])
     and b.created_at >= (select expansion_launched_at from public.booking_settings where id)
     and b.exclude_reason is null
     and b.paid_in_full_at is not null
  union all
  select 'request'::text, l.ref, l.created_at, l.customer_phone, l.channel, s.service, l.paid_in_full_at
    from public.leads l
    cross join lateral unnest(l.completed_services) as s (service)
   where l.attribution->>'site' = '2026-12-expansion'
     and l.channel = any (array['organic_search', 'ai_assistant', 'organic_social', 'web_referral'])
     and l.created_at >= (select expansion_launched_at from public.booking_settings where id)
     and l.exclude_reason is null
     and l.paid_in_full_at is not null;

-- One row per service: met once at least one qualifying job exists. A combined job counts for each
-- service in it. Two rows for the same customer and service count as one customer.
create or replace view public.organic_milestone with (security_invoker = true) as
  select s.service,
         count(j.ref) > 0                                   as met,
         count(distinct j.customer_phone)                   as customers,
         min(j.paid_in_full_at)                             as first_paid_at,
         (array_agg(j.ref order by j.paid_in_full_at))[1]   as first_ref
    from unnest(array['gutter', 'window', 'guards']) as s (service)
    left join public.organic_jobs j on j.service = s.service
   group by s.service;

-- ---------------------------------------------------------------- access

do $$
begin
  -- Supabase's client-facing roles get nothing. The site reaches these only through the server key.
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.leads, public.organic_jobs, public.organic_milestone from anon, authenticated';
    execute 'revoke execute on function public.create_booking(jsonb) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant select, insert, update on public.leads to service_role';
    execute 'grant select on public.organic_jobs, public.organic_milestone to service_role';
    execute 'grant execute on function public.create_booking(jsonb) to service_role';
  end if;
end $$;
