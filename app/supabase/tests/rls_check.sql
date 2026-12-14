-- Home budget planner v2: check of the database rules (step 8; trash updated in step 13 part 3).
-- Run in the Supabase dashboard › SQL Editor (paste all, Run), any number of times.
-- It plays two made-up people, Anna and Ben, plus someone not logged in, and removes them at the end:
-- nothing stays in the database. Every row of the result should say PASS.

begin;

create temp table r (n serial, test text, result text);
grant all on r to authenticated, anon;
grant usage on sequence r_n_seq to authenticated, anon;

create function pg_temp.ok(t text, passed boolean) returns void language sql as $$
  insert into r (test, result) values (t, case when passed then 'PASS' else 'FAIL' end)
$$;
-- runs a statement that must be refused
create function pg_temp.refused(t text, stmt text) returns void language plpgsql as $$
begin
  execute stmt;
  perform pg_temp.ok(t, false);
exception when others then
  perform pg_temp.ok(t, true);
end $$;
-- as postgres; the people get their own rights below
create function pg_temp.as_person(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true)
$$;

-- two made-up accounts (the database makes their profile and "Other" rows)
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values ('00000000-0000-4000-8000-00000000000a', 'anna.check@example.com', 'authenticated', 'authenticated', '{"name":"Anna"}'),
       ('00000000-0000-4000-8000-00000000000b', 'ben.check@example.com', 'authenticated', 'authenticated', '{"name":"Ben"}');

select pg_temp.ok('New account: profile made', (select count(*) from public.profiles
  where id in ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b')) = 2);
select pg_temp.ok('New account: "Other" in all 5 groups and the "Other" place', (select count(*) from public.categories
  where user_id = '00000000-0000-4000-8000-00000000000a' and is_other) = 5
  and (select count(*) from public.places where user_id = '00000000-0000-4000-8000-00000000000a' and is_other) = 1);

-- ======================================================== Anna adds her data
set local role authenticated;
select pg_temp.as_person('00000000-0000-4000-8000-00000000000a');

insert into public.categories (id, grp, name, plan)
values ('00000000-0000-4000-8000-0000000000c1', 'expenses', 'Groceries', 170000);
insert into public.places (id, name, groups) values ('00000000-0000-4000-8000-0000000000d1', 'Biedronka', '{expenses}');
insert into public.goals (id, name, target) values ('00000000-0000-4000-8000-0000000000e1', 'Holiday', 500000);
insert into public.items (id, grp, title, category_id, place_id, amount, date, goal_id)
values ('00000000-0000-4000-8000-0000000000f1', 'expenses', 'Shopping', '00000000-0000-4000-8000-0000000000c1',
        '00000000-0000-4000-8000-0000000000d1', 12345, '2026-12-03', '00000000-0000-4000-8000-0000000000e1');
insert into public.recurrence_rules (id, start_date, repeat_kind, grp, title, category_id, place_id, amount)
values ('00000000-0000-4000-8000-0000000000a1', '2026-12-10', 'monthly', 'expenses', 'Gym',
        '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1', 9900);
insert into public.items (grp, title, category_id, place_id, amount, date, rule_id, rule_date)
values ('expenses', 'Gym', '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
        9900, '2026-12-10', '00000000-0000-4000-8000-0000000000a1', '2026-12-10');
insert into public.openings (month, amount) values ('2026-12', 250000);
insert into public.group_plans (grp, amount) values ('expenses', 400000);
insert into public.month_plans (month, category_id, amount) values ('2026-12', '00000000-0000-4000-8000-0000000000c1', 200000);

select pg_temp.ok('Anna: adds and sees her own data', (select count(*) from public.items) = 2
  and (select count(*) from public.categories) = 6 and (select count(*) from public.profiles) = 1);
select pg_temp.refused('Anna: second item from the same rule and date is refused (two devices)',
  $s$insert into public.items (grp, title, category_id, place_id, amount, date, rule_id, rule_date)
     values ('expenses', 'Gym', '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
             9900, '2026-12-10', '00000000-0000-4000-8000-0000000000a1', '2026-12-10')$s$);
select pg_temp.refused('Anna: item with a category of another group is refused',
  $s$insert into public.items (grp, title, category_id, place_id, amount, date)
     values ('bills', 'X', '00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1', 1, '2026-12-01')$s$);
select pg_temp.refused('Anna: can''t rename her built-in "Other"',
  $s$update public.categories set name = 'Misc' where is_other and grp = 'expenses'$s$);
with d as (delete from public.categories where is_other returning 1)
select pg_temp.ok('Anna: can''t delete her built-in "Other"', (select count(*) from d) = 0);
select pg_temp.refused('Anna: can''t make a second "Other"',
  $s$insert into public.categories (grp, name, is_other) values ('bills', 'Other 2', true)$s$);
select pg_temp.refused('Anna: can''t change her email by hand (it follows the login)',
  $s$update public.profiles set email = 'x@example.com'$s$);
select pg_temp.refused('Anna: can''t write rows in Ben''s name',
  $s$insert into public.goals (user_id, name) values ('00000000-0000-4000-8000-00000000000b', 'Bad')$s$);

-- ======================================================== Ben tries to reach Anna's data
select pg_temp.as_person('00000000-0000-4000-8000-00000000000b');

select pg_temp.ok('Ben: sees none of Anna''s items, goals, plans, openings',
  (select count(*) from public.items) = 0 and (select count(*) from public.goals) = 0
  and (select count(*) from public.recurrence_rules) = 0 and (select count(*) from public.openings) = 0
  and (select count(*) from public.group_plans) = 0 and (select count(*) from public.month_plans) = 0);
select pg_temp.ok('Ben: sees only his own profile, categories and place',
  (select count(*) from public.profiles) = 1 and (select count(*) from public.categories) = 5
  and (select count(*) from public.places) = 1);
with u as (update public.items set amount = 1 where id = '00000000-0000-4000-8000-0000000000f1' returning 1)
select pg_temp.ok('Ben: can''t change Anna''s item', (select count(*) from u) = 0);
with d as (delete from public.items where id = '00000000-0000-4000-8000-0000000000f1' returning 1)
select pg_temp.ok('Ben: can''t delete Anna''s item', (select count(*) from d) = 0);
with u as (update public.profiles set name = 'Hacked' where id = '00000000-0000-4000-8000-00000000000a' returning 1)
select pg_temp.ok('Ben: can''t change Anna''s profile', (select count(*) from u) = 0);
select pg_temp.refused('Ben: can''t add an item into Anna''s budget',
  $s$insert into public.items (user_id, grp, title, category_id, place_id, amount, date)
     values ('00000000-0000-4000-8000-00000000000a', 'expenses', 'X', '00000000-0000-4000-8000-0000000000c1',
             '00000000-0000-4000-8000-0000000000d1', 1, '2026-12-01')$s$);
select pg_temp.refused('Ben: can''t use Anna''s category in his own item',
  $s$insert into public.items (grp, title, category_id, place_id, amount, date)
     select 'expenses', 'X', '00000000-0000-4000-8000-0000000000c1', id, 1, '2026-12-01'
     from public.places where is_other$s$);

-- ======================================================== someone not logged in
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select pg_temp.refused('Not logged in: can''t read items', 'select count(*) from public.items');
select pg_temp.refused('Not logged in: can''t read profiles', 'select count(*) from public.profiles');
select pg_temp.refused('Not logged in: can''t add anything',
  $s$insert into public.goals (user_id, name) values ('00000000-0000-4000-8000-00000000000a', 'X')$s$);

-- ======================================================== 30-day trash
reset role;
set local role authenticated;
select pg_temp.as_person('00000000-0000-4000-8000-00000000000a');
update public.profiles set deleted_at = '2000-01-01';
select pg_temp.ok('Trash: deleting stores today''s time (not a made-up date)',
  (select deleted_at::date from public.profiles) = current_date);
select pg_temp.ok('Trash: a deleted account sees none of its data, only its profile',
  (select count(*) from public.items) = 0 and (select count(*) from public.categories) = 0
  and (select count(*) from public.profiles) = 1);
select pg_temp.refused('Trash: a deleted account can''t add data',
  $s$insert into public.goals (name) values ('X')$s$);
select pg_temp.refused('Trash: a deleted account can only be restored, not changed',
  $s$update public.profiles set name = 'X'$s$);
update public.profiles set deleted_at = null;
select pg_temp.ok('Trash: restore brings everything back', (select count(*) from public.items) = 2
  and (select count(*) from public.goals) = 1);

update public.profiles set deleted_at = now();
reset role;
select pg_temp.ok('Trash: Delete account sends no email to a test address (example.com)',
  private.send_trash_email('00000000-0000-4000-8000-00000000000a', 'account-deleted') is null);
select pg_temp.ok('Trash: removal for good waits 30 days', private.trash_purge() = 0);
select pg_temp.ok('Trash: no warning before day 29', private.trash_warn() = 0);
-- step 13 part 3: day D+30 at 23:59 Warsaw, after a warning sent at least 20 hours before
update public.profiles set deleted_at = now() - interval '31 days'
  where id = '00000000-0000-4000-8000-00000000000a';
select pg_temp.ok('Trash: not removed without the warning', private.trash_purge() = 0);
select pg_temp.ok('Trash: the warning is sent once', private.trash_warn() = 1 and private.trash_warn() = 0);
select pg_temp.ok('Trash: not removed until 20 hours after the warning', private.trash_purge() = 0);
update public.profiles set deletion_warned_at = now() - interval '21 hours'
  where id = '00000000-0000-4000-8000-00000000000a';
select pg_temp.ok('Trash: after 30 days and the warning the account is removed', private.trash_purge() = 1);
select pg_temp.ok('Trash: with all its data', (select count(*) from public.items where user_id = '00000000-0000-4000-8000-00000000000a') = 0
  and (select count(*) from public.categories where user_id = '00000000-0000-4000-8000-00000000000a') = 0
  and (select count(*) from public.profiles where id = '00000000-0000-4000-8000-00000000000a') = 0
  and not exists (select 1 from auth.users where id = '00000000-0000-4000-8000-00000000000a'));
select pg_temp.ok('Trash: other people are not touched',
  exists (select 1 from public.profiles where id = '00000000-0000-4000-8000-00000000000b'));
select pg_temp.ok('Trash: the daily job runs at 23:59 Warsaw (21:59 and 22:59 UTC)',
  exists (select 1 from cron.job where jobname = 'trash-daily' and schedule = '59 21,22 * * *')
  and not exists (select 1 from cron.job where jobname = 'purge-deleted-accounts'));
select pg_temp.ok('Trash: the removal day is the Warsaw day of Delete account + 30',
  private.removal_day('2026-12-01 23:30+00') = '2027-01-01' and private.removal_day('2026-12-01 10:00+00') = '2026-12-31');

-- ======================================================== the database's own checks
select pg_temp.ok('Every table has row level security on', not exists (
  select 1 from pg_tables where schemaname = 'public' and not rowsecurity));

-- clean up: remove the made-up people
delete from auth.users where id in ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b');
select pg_temp.ok('Clean-up: nothing of the test stays', not exists (
  select 1 from public.profiles where email like '%.check@example.com'));

commit;

select n as "#", test as "Check", result as "Result" from r order by n;
