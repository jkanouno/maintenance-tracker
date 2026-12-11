-- Row-level security checks for requirement R12 ("0 records viewable when signed out
-- or from another account"). Run with:  npx supabase test db   (needs `supabase start`)

begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Two test users
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'blair@example.com');

-- Act as Alex and create some data
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.properties (id, name) values ('10000000-0000-0000-0000-000000000001', 'Alex home');
insert into public.items (id, property_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Furnace');
insert into public.service_records (item_id, service_date, work) values ('20000000-0000-0000-0000-000000000001', '2026-10-06', 'Tune-up');

select is((select count(*) from public.service_records)::int, 1, 'Alex sees their own record');
select is((select owner_id from public.properties limit 1), '00000000-0000-0000-0000-0000000000a1'::uuid, 'owner_id defaults to the signed-in user');

-- Switch to Blair
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select is((select count(*) from public.properties)::int, 0, 'Blair cannot see Alex''s properties');
select is((select count(*) from public.service_records)::int, 0, 'Blair cannot see Alex''s records');

select throws_ok(
  $$ insert into public.items (property_id, name) values ('10000000-0000-0000-0000-000000000001', 'Sneaky item') $$,
  '42501', null, 'Blair cannot add items to Alex''s property'
);

select lives_ok(
  $$ update public.service_records set work = 'changed' $$,
  'Blair''s update runs but matches no rows'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is((select work from public.service_records limit 1), 'Tune-up', 'Alex''s record was not changed by Blair');

-- Signed-out requests get nothing at all
reset role;
set local role anon;
select throws_ok($$ select * from public.service_records $$, '42501', null, 'Signed-out users are refused');

select * from finish();
rollback;
