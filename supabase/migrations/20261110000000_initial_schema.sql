-- Paper Trail: initial schema
--
-- Every row belongs to one user (owner_id). Row-level security makes sure a user
-- can only read and write their own rows (requirement R12). Shared household
-- accounts (stretch goal) will replace owner_id checks with a membership table later.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.properties (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now()
);

create table public.items (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id  uuid not null references public.properties (id) on delete cascade,
  name         text not null check (length(trim(name)) > 0),
  location     text,
  created_at   timestamptz not null default now()
);

-- One row per invoice photo sent for reading. Keeping the raw result next to the
-- record the user finally saved lets us measure extraction accuracy (R2, task G3).
create table public.invoice_scans (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  photo_path  text not null,                       -- path in the "invoices" bucket
  status      text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  result      jsonb,                               -- ExtractedInvoice returned to the app
  raw         jsonb,                               -- summary of Textract output, for evaluation
  error       text,
  created_at  timestamptz not null default now()
);

create table public.service_records (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id           uuid not null references public.items (id) on delete cascade,
  service_date      date not null,
  vendor            text not null default '',
  cost              numeric(12, 2) check (cost is null or cost >= 0),
  work              text not null check (length(trim(work)) > 0),
  paid_by_warranty  boolean not null default false,
  photo_path        text,                          -- path in the "invoices" bucket
  source            text not null default 'manual' check (source in ('scan', 'manual')),
  scan_id           uuid references public.invoice_scans (id) on delete set null,
  created_at        timestamptz not null default now()
);

create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id     uuid references public.items (id) on delete set null,
  kind        text not null check (kind in ('warranty', 'ownership', 'receipt')),
  title       text not null check (length(trim(title)) > 0),
  detail      text not null default '',
  expires_on  date,                                -- warranties only
  covers      text[] not null default '{}',
  remind      boolean not null default false,
  file_path   text,                                -- path in the "documents" bucket
  created_at  timestamptz not null default now()
);

create table public.reminders (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id           uuid not null references public.items (id) on delete cascade,
  label             text not null,
  due_on            date not null,
  source_record_id  uuid references public.service_records (id) on delete set null,
  done_at           timestamptz,
  created_at        timestamptz not null default now()
);

create index properties_owner_idx       on public.properties (owner_id);
create index items_owner_idx            on public.items (owner_id);
create index items_property_idx         on public.items (property_id);
create index invoice_scans_owner_idx    on public.invoice_scans (owner_id);
create index service_records_owner_idx  on public.service_records (owner_id);
create index service_records_item_idx   on public.service_records (item_id, service_date desc);
create index documents_owner_idx        on public.documents (owner_id);
create index documents_item_idx         on public.documents (item_id);
create index reminders_owner_due_idx    on public.reminders (owner_id, due_on);

-- ---------------------------------------------------------------------------
-- Privileges: signed-in users only. Anonymous (signed-out) requests get nothing.
-- Note: Supabase "anonymous sign-ins" still use the authenticated role.
-- ---------------------------------------------------------------------------

revoke all on public.properties, public.items, public.invoice_scans, public.service_records,
              public.documents, public.reminders from anon;
grant select, insert, update, delete on public.properties, public.items, public.invoice_scans,
              public.service_records, public.documents, public.reminders to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.properties      enable row level security;
alter table public.items           enable row level security;
alter table public.invoice_scans   enable row level security;
alter table public.service_records enable row level security;
alter table public.documents       enable row level security;
alter table public.reminders       enable row level security;

-- Helper checks used by insert/update policies so a user can't attach their rows
-- to someone else's property or item.
create function public.owns_property(p_id uuid) returns boolean
  language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.properties where id = p_id and owner_id = (select auth.uid())) $$;

create function public.owns_item(i_id uuid) returns boolean
  language sql stable security invoker set search_path = ''
as $$ select exists (select 1 from public.items where id = i_id and owner_id = (select auth.uid())) $$;

-- properties
create policy "Owners read their properties" on public.properties
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add properties" on public.properties
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners update their properties" on public.properties
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Owners delete their properties" on public.properties
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- items
create policy "Owners read their items" on public.items
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add items to their properties" on public.items
  for insert to authenticated with check ((select auth.uid()) = owner_id and public.owns_property(property_id));
create policy "Owners update their items" on public.items
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id and public.owns_property(property_id));
create policy "Owners delete their items" on public.items
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- invoice_scans
create policy "Owners read their scans" on public.invoice_scans
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add scans" on public.invoice_scans
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners update their scans" on public.invoice_scans
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Owners delete their scans" on public.invoice_scans
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- service_records
create policy "Owners read their records" on public.service_records
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add records to their items" on public.service_records
  for insert to authenticated with check ((select auth.uid()) = owner_id and public.owns_item(item_id));
create policy "Owners update their records" on public.service_records
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id and public.owns_item(item_id));
create policy "Owners delete their records" on public.service_records
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- documents (item is optional, e.g. a home deed)
create policy "Owners read their documents" on public.documents
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add documents" on public.documents
  for insert to authenticated
  with check ((select auth.uid()) = owner_id and (item_id is null or public.owns_item(item_id)));
create policy "Owners update their documents" on public.documents
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id and (item_id is null or public.owns_item(item_id)));
create policy "Owners delete their documents" on public.documents
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- reminders
create policy "Owners read their reminders" on public.reminders
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners add reminders to their items" on public.reminders
  for insert to authenticated with check ((select auth.uid()) = owner_id and public.owns_item(item_id));
create policy "Owners update their reminders" on public.reminders
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id and public.owns_item(item_id));
create policy "Owners delete their reminders" on public.reminders
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- Storage: private buckets, one folder per user ("<user id>/<file>")
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('invoices',  'invoices',  false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'application/pdf']),
  ('documents', 'documents', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy "Users read files in their folder" on storage.objects
  for select to authenticated
  using (bucket_id in ('invoices', 'documents') and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "Users upload to their folder" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('invoices', 'documents') and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "Users replace files in their folder" on storage.objects
  for update to authenticated
  using (bucket_id in ('invoices', 'documents') and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id in ('invoices', 'documents') and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
create policy "Users delete files in their folder" on storage.objects
  for delete to authenticated
  using (bucket_id in ('invoices', 'documents') and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

-- ---------------------------------------------------------------------------
-- Demo data for usability testing: fills the signed-in user's account with the
-- same example home, items, records and warranties the frontend shows today.
-- Called from the app with supabase.rpc('seed_demo_data'). Does nothing if the
-- user already has data.
-- ---------------------------------------------------------------------------

create function public.seed_demo_data() returns void
  language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  home uuid; vehicles uuid;
  furnace uuid; water_heater uuid; dryer uuid; roof uuid; car uuid;
begin
  if uid is null then
    raise exception 'Sign in before loading demo data';
  end if;
  if exists (select 1 from public.properties where owner_id = uid) then
    return;
  end if;

  insert into public.properties (name) values ('Home · 412 Maple St') returning id into home;
  insert into public.properties (name) values ('Vehicles') returning id into vehicles;

  insert into public.items (property_id, name, location) values (home, 'Furnace', 'Basement') returning id into furnace;
  insert into public.items (property_id, name, location) values (home, 'Water heater', 'Basement') returning id into water_heater;
  insert into public.items (property_id, name, location) values (home, 'Dryer', 'Laundry room') returning id into dryer;
  insert into public.items (property_id, name) values (home, 'Roof') returning id into roof;
  insert into public.items (property_id, name) values (vehicles, 'Family car') returning id into car;

  insert into public.service_records (item_id, service_date, vendor, cost, work, paid_by_warranty) values
    (furnace,      '2024-01-09', 'Comfort Pro HVAC',             4850, 'New furnace installed', false),
    (furnace,      '2025-10-14', 'Brightside Heating & Cooling',  165, 'Annual tune-up',        false),
    (furnace,      '2026-03-12', 'Brightside Heating & Cooling',    0, 'Igniter replaced',      true),
    (water_heater, '2025-06-18', 'Clearwater Plumbing',           120, 'Tank flushed',          false),
    (dryer,        '2026-05-02', 'ClearFlow Vent Co.',            139, 'Dryer vent cleaned',    false),
    (roof,         '2024-04-04', 'Summit Roofing',                150, 'Roof inspected',        false),
    (car,          '2026-08-02', 'Main Street Auto',               64, 'Oil change',            false);

  insert into public.documents (item_id, kind, title, detail, expires_on, covers) values
    (water_heater, 'warranty',  'Water heater warranty',  'Tank and labor',     current_date + 24, array['Leaks from the tank', 'Parts and labor for repairs']),
    (furnace,      'warranty',  'Furnace warranty',       'Parts only',         '2029-01-09',      array['Replacement parts']),
    (roof,         'warranty',  'Roof warranty',          'Shingles',           '2044-04-04',      array['Shingle defects']),
    (car,          'ownership', 'Family car title',       'Proof of ownership', null,              '{}'),
    (null,         'ownership', 'Home deed',              '412 Maple St',       null,              '{}'),
    (dryer,        'receipt',   'Dryer purchase receipt', 'Bought Mar 3, 2021', null,              '{}');

  insert into public.reminders (item_id, label, due_on) values
    (furnace, 'Replace the furnace filter', current_date + 10),
    (dryer,   'Clean the dryer vent',       '2027-05-02');
end;
$$;

revoke execute on function public.seed_demo_data() from anon, public;
grant execute on function public.seed_demo_data() to authenticated;
