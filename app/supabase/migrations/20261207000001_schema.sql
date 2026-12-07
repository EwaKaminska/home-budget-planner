-- Home budget planner v2: database (step 8, see PLAN.md › "Step 8 decisions").
-- Run once in the Supabase dashboard › SQL Editor (paste all, Run).
--
-- What it makes:
--   profiles          one row per person (made by the database when an account is created)
--   group_plans       default monthly plan per group
--   categories        per group; general or one-month; the built-in "Other" in every group
--   places            one list, each marked for the groups it's used in; the built-in "Other"
--   goals             name, optional target and deadline
--   recurrence_rules  repeating items
--   items             every transaction of all five groups (one table, see "Group features")
--   month_plans       a plan changed for one month (a group or a category)
--   openings          a corrected start balance of a month
-- Rules: every person reads and changes only their own rows (row level security); a deleted account
-- waits 30 days in the trash (hidden), then a daily job removes it for good.
-- Amounts are whole grosze/cents (bigint), months 'YYYY-MM' text, dates real dates.

-- ---------------------------------------------------------------- helpers
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- keeps updated_at current on every change
create or replace function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  name        text not null default '',
  currency    text not null default 'PLN' check (currency in ('PLN', 'EUR', 'USD')),
  language    text not null default 'pl' check (language in ('pl', 'en')),
  theme       text not null default 'system' check (theme in ('light', 'dark', 'system')),
  ui          jsonb not null default '{}'::jsonb, -- small view choices: chart, section views...
  tour_seen   boolean not null default false,
  start_done  boolean not null default false,
  deleted_at  timestamptz,                         -- set = in the trash (30 days)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Is the logged-in person's account active (not in the trash)? Used by the rules of every data table.
-- Runs with the person's own rights: it can only see their own profile.
create or replace function public.account_active() returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.deleted_at is null
  )
$$;

-- Trash rules on the profile:
--  - from the app, "delete" stores the time now and "restore" clears it (no made-up dates);
--  - a deleted profile can only be restored, nothing else changes.
create or replace function private.profile_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if old.deleted_at is not null and new.deleted_at is not null then
      raise exception 'This account is deleted. It can only be restored.';
    end if;
    if new.deleted_at is distinct from old.deleted_at and new.deleted_at is not null then
      new.deleted_at := now();
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function private.profile_guard();
create trigger profiles_updated before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- group plans
create table public.group_plans (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  grp        text not null check (grp in ('income', 'expenses', 'bills', 'debt', 'savings')),
  amount     bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, grp)
);

-- ---------------------------------------------------------------- categories
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  grp        text not null check (grp in ('income', 'expenses', 'bills', 'debt', 'savings')),
  name       text not null check (length(trim(name)) between 1 and 100),
  plan       bigint,                       -- default monthly plan
  month      text check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'), -- set = a one-month category
  is_other   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, id, grp),
  check (not is_other or month is null)
);
-- one "Other" per group; names not taken twice in a group (general, or within one month)
create unique index categories_one_other on public.categories (user_id, grp) where is_other;
create unique index categories_name_general on public.categories (user_id, grp, lower(name)) where month is null;
create unique index categories_name_month on public.categories (user_id, grp, month, lower(name)) where month is not null;

-- ---------------------------------------------------------------- places
create table public.places (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 100),
  groups     text[] not null
             check (cardinality(groups) >= 1
                    and groups <@ array['income', 'expenses', 'bills', 'debt', 'savings']),
  is_other   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index places_one_other on public.places (user_id) where is_other;
create unique index places_name on public.places (user_id, lower(name));

-- The built-in "Other" category and place keep their name, group(s) and role.
create or replace function private.other_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_other and (new.is_other is distinct from old.is_other or new.name is distinct from old.name) then
    raise exception 'The built-in "Other" can''t be renamed.';
  end if;
  if not old.is_other and new.is_other then
    raise exception 'Only the database makes the built-in "Other".';
  end if;
  if tg_table_name = 'categories' and old.is_other and new.grp is distinct from old.grp then
    raise exception 'The built-in "Other" stays in its group.';
  end if;
  if tg_table_name = 'places' and old.is_other
     and not (new.groups @> array['income', 'expenses', 'bills', 'debt', 'savings']) then
    raise exception 'The built-in "Other" place is in every group.';
  end if;
  return new;
end $$;

create trigger categories_other before update on public.categories
  for each row execute function private.other_guard();
create trigger places_other before update on public.places
  for each row execute function private.other_guard();
create trigger categories_updated before update on public.categories
  for each row execute function private.set_updated_at();
create trigger places_updated before update on public.places
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- goals
create table public.goals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 100),
  target     bigint,
  deadline   date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create trigger goals_updated before update on public.goals
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- repeating rules
create table public.recurrence_rules (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- when
  start_date      date not null,
  until_date      date,
  repeat_kind     text not null check (repeat_kind in ('weekly', 'days', 'monthly')),
  repeat_interval smallint not null default 1 check (repeat_interval between 1 and 365),
  weekdays        smallint[] check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]), -- 0 = Sunday
  done_dates      date[] not null default '{}', -- dates already made (or deleted on purpose): never made again
  -- the item it makes
  grp             text not null check (grp in ('income', 'expenses', 'bills', 'debt', 'savings')),
  title           text not null check (length(title) <= 200),
  category_id     uuid not null,
  place_id        uuid not null,
  amount          bigint not null,
  formula         text check (length(formula) <= 200),
  direction       text check (direction in ('deposit', 'withdrawal')),
  purpose         text check (purpose in ('planned', 'everyday')),
  goal_id         uuid,
  note            text check (length(note) <= 2000),
  account         text check (length(account) <= 100),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, id),
  check (until_date is null or until_date >= start_date),
  check ((repeat_kind = 'weekly') = (weekdays is not null)),
  check (direction is null or grp = 'savings'),
  check (purpose is null or direction = 'withdrawal'),
  -- links only to the same person's rows (and a category of the same group)
  foreign key (user_id, category_id, grp) references public.categories (user_id, id, grp),
  foreign key (user_id, place_id) references public.places (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete set null (goal_id)
);
create index rules_category on public.recurrence_rules (user_id, category_id, grp);
create index rules_place on public.recurrence_rules (user_id, place_id);
create index rules_goal on public.recurrence_rules (user_id, goal_id);
create trigger rules_updated before update on public.recurrence_rules
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- items
create table public.items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  grp         text not null check (grp in ('income', 'expenses', 'bills', 'debt', 'savings')),
  title       text not null check (length(title) <= 200),
  category_id uuid not null,
  place_id    uuid not null,
  amount      bigint not null,
  formula     text check (length(formula) <= 200), -- what was typed when it was a sum, e.g. "53*2"
  date        date not null,
  done        boolean not null default false,     -- Paid / Received
  direction   text check (direction in ('deposit', 'withdrawal')), -- Savings only
  purpose     text check (purpose in ('planned', 'everyday')),     -- Savings withdrawals only
  goal_id     uuid,
  note        text check (length(note) <= 2000),
  account     text check (length(account) <= 100), -- Savings only, for the later Assets module
  rule_id     uuid,                                -- made by a repeating rule
  rule_date   date,                                -- the rule's date it was made for (never changes)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (direction is null or grp = 'savings'),
  check (purpose is null or direction = 'withdrawal'),
  check (rule_id is null or rule_date is not null),
  foreign key (user_id, category_id, grp) references public.categories (user_id, id, grp),
  foreign key (user_id, place_id) references public.places (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete set null (goal_id),
  foreign key (user_id, rule_id) references public.recurrence_rules (user_id, id) on delete set null (rule_id)
);
-- Two devices opening the same month: a rule makes its item for a date only once.
create unique index items_one_per_rule_date on public.items (rule_id, rule_date) where rule_id is not null;
create index items_by_date on public.items (user_id, date);
create index items_category on public.items (user_id, category_id, grp);
create index items_place on public.items (user_id, place_id);
create index items_goal on public.items (user_id, goal_id);
create index items_rule on public.items (user_id, rule_id);
create trigger items_updated before update on public.items
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- one-month plans
create table public.month_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  grp         text check (grp in ('income', 'expenses', 'bills', 'debt', 'savings')), -- a group's plan...
  category_id uuid,                                                                     -- ...or a category's
  amount      bigint, -- empty = no plan this month, even if there is a default
  updated_at  timestamptz not null default now(),
  check ((grp is null) <> (category_id is null)),
  foreign key (user_id, category_id) references public.categories (user_id, id) on delete cascade
);
create unique index month_plans_group on public.month_plans (user_id, month, grp) where grp is not null;
create unique index month_plans_category on public.month_plans (user_id, month, category_id) where category_id is not null;
create index month_plans_category_fk on public.month_plans (user_id, category_id);
create trigger month_plans_updated before update on public.month_plans
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------- start of month (corrected)
create table public.openings (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month      text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount     bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- ---------------------------------------------------------------- new account
-- When an account is created (step 9), the database makes its profile, an "Other" category
-- in every group and the "Other" place.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''),
          coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''));
  insert into public.categories (user_id, grp, name, is_other)
  select new.id, g, 'Other', true from unnest(array['income', 'expenses', 'bills', 'debt', 'savings']) g;
  insert into public.places (user_id, name, groups, is_other)
  values (new.id, 'Other', array['income', 'expenses', 'bills', 'debt', 'savings'], true);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- The login email changes (step 9): the profile follows.
create or replace function private.handle_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email after update of email on auth.users
  for each row execute function private.handle_email_change();

-- ---------------------------------------------------------------- who may do what
-- Not logged in: nothing at all.
revoke all on public.profiles, public.group_plans, public.categories, public.places, public.goals,
  public.recurrence_rules, public.items, public.month_plans, public.openings from anon;
-- Profile: made by the database, removed by the 30-day trash; the person changes only these fields.
revoke insert, update, delete on public.profiles from authenticated;
grant update (name, currency, language, theme, ui, tour_seen, start_done, deleted_at)
  on public.profiles to authenticated;

alter table public.profiles enable row level security;
alter table public.group_plans enable row level security;
alter table public.categories enable row level security;
alter table public.places enable row level security;
alter table public.goals enable row level security;
alter table public.recurrence_rules enable row level security;
alter table public.items enable row level security;
alter table public.month_plans enable row level security;
alter table public.openings enable row level security;

-- the own profile, also while in the trash (so the app can offer "Restore")
create policy "own profile: read" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "own profile: change" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- the own data, only while the account is active
create policy "own rows" on public.group_plans for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows" on public.goals for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows" on public.recurrence_rules for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows" on public.items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows" on public.month_plans for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows" on public.openings for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));

-- categories and places: like the others, but the built-in "Other" can't be deleted
create policy "own rows: read" on public.categories for select to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows: add" on public.categories for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.account_active()) and not is_other);
create policy "own rows: change" on public.categories for update to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows: delete" on public.categories for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()) and not is_other);

create policy "own rows: read" on public.places for select to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows: add" on public.places for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.account_active()) and not is_other);
create policy "own rows: change" on public.places for update to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()))
  with check (user_id = (select auth.uid()) and (select public.account_active()));
create policy "own rows: delete" on public.places for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.account_active()) and not is_other);

-- ---------------------------------------------------------------- 30-day trash: removal for good
create or replace function private.purge_deleted_accounts() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.users u
  using public.profiles p
  where p.id = u.id and p.deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n; -- how many accounts were removed
end $$;
revoke execute on function private.purge_deleted_accounts() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
-- every day at 03:15 (UTC)
select cron.schedule('purge-deleted-accounts', '15 3 * * *', 'select private.purge_deleted_accounts()');
