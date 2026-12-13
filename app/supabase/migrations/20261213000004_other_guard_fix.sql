-- Home budget planner v2: fix of the "Other" guard (step 12 part 1).
-- Run once in the Supabase dashboard › SQL Editor (paste all, Run), after 20261213000003.
--
-- The step-8 guard of the built-in "Other" read `new.grp` in one condition for both tables; places have no `grp`,
-- so every change of a place failed ("record "new" has no field "grp""). The same rules, with the category check
-- and the place check kept apart. Nothing else changes.

create or replace function private.other_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_other and (new.is_other is distinct from old.is_other or new.name is distinct from old.name) then
    raise exception 'The built-in "Other" can''t be renamed.';
  end if;
  if not old.is_other and new.is_other then
    raise exception 'Only the database makes the built-in "Other".';
  end if;
  if old.is_other then
    if tg_table_name = 'categories' then
      if new.grp is distinct from old.grp then
        raise exception 'The built-in "Other" stays in its group.';
      end if;
    elsif not (new.groups @> array['income', 'expenses', 'bills', 'debt', 'savings']) then
      raise exception 'The built-in "Other" place is in every group.';
    end if;
  end if;
  return new;
end $$;
