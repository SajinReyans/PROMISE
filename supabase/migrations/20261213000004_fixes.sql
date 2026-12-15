-- Fixes: habit toggle crash, and seeding into other users' accounts

create or replace function public.rpc_toggle_habit(
  p_habit_id uuid,
  p_local_date date,
  p_done boolean
)
returns table (
  habit_id uuid,
  current_streak integer,
  best_streak integer,
  done_today boolean
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_anchor date;
  v_streak integer := 0;
  v_best integer := 0;
  v_done boolean := false;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  perform 1 from public.habits h
  where h.id = p_habit_id and h.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Habit not found';
  end if;

  if p_done then
    insert into public.habit_logs (habit_id, user_id, completed_date)
    values (p_habit_id, v_user_id, p_local_date)
    on conflict on constraint habit_logs_unique_per_day do nothing;
    v_done := true;
    v_anchor := p_local_date;
  else
    delete from public.habit_logs hl
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
      and hl.completed_date = p_local_date;
    v_done := false;
    v_anchor := p_local_date - 1;
  end if;

  with recursive streak_days as (
    select hl.completed_date as d
    from public.habit_logs hl
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
      and hl.completed_date = v_anchor
    union all
    select hl.completed_date as d
    from public.habit_logs hl
    join streak_days sd on hl.completed_date = sd.d - 1
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
  )
  select count(*)::integer into v_streak from streak_days;

  update public.habits h
  set
    current_streak = v_streak,
    best_streak = greatest(h.best_streak, v_streak)
  where h.id = p_habit_id and h.user_id = v_user_id
  returning h.best_streak into v_best;

  return query select p_habit_id, v_streak, v_best, v_done;
end;
$$;

create or replace function public.seed_default_expense_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  insert into public.expense_categories (user_id, name, budget, sort_order)
  values
    (p_user_id, 'FOOD & GROCERIES', 0, 0),
    (p_user_id, 'TRANSPORT', 0, 1),
    (p_user_id, 'BILLS & UTILITIES', 0, 2),
    (p_user_id, 'HEALTH & FITNESS', 0, 3),
    (p_user_id, 'OTHER', 0, 4)
  on conflict (user_id, name) do nothing;
end;
$$;

revoke execute on function public.seed_default_expense_categories(uuid) from public, anon;