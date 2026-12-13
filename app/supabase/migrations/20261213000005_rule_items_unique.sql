-- Home budget planner v2: one item per repeating rule and date, in a form the app can use (step 12 part 2).
-- Run once in the Supabase dashboard › SQL Editor (paste all, Run), after 20261213000004.
--
-- Two devices opening the same month both make that month's repeating items. Step 8 already refused the second copy
-- (a unique index on rule + date, only for rule items). The app's "save, but skip a copy that is already there"
-- (insert … on conflict do nothing) needs a plain unique constraint on those two columns. Plain items have no rule
-- (empty rule_id), and empty values never clash, so the rule stays exactly the same.

drop index if exists public.items_one_per_rule_date;
alter table public.items add constraint items_one_per_rule_date unique (rule_id, rule_date);
