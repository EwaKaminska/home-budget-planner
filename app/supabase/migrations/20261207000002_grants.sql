-- Home budget planner v2: who may use the tables (step 8, after the first check).
-- New Supabase projects don't open new tables to logged-in people by themselves, so the app couldn't
-- read or write anything. This opens exactly what the rules (row level security) then narrow down to
-- "only your own rows", and takes away TRUNCATE (empties a whole table, skipping those rules).
-- Run once in the SQL Editor.

-- logged-in people: read, add, change, delete (each row still only their own, see the rules)
grant select, insert, update, delete on public.group_plans, public.categories, public.places, public.goals,
  public.recurrence_rules, public.items, public.month_plans, public.openings to authenticated;
-- the profile: read; change only some fields (given in the first script); made and removed by the database
grant select on public.profiles to authenticated;

-- the server's own key (later steps, never in the browser): full use
grant select, insert, update, delete on all tables in schema public to service_role;

-- nobody gets these through the app
revoke truncate, references, trigger on all tables in schema public from anon, authenticated, service_role;
