-- Fix: preserve habits.best_streak as an all-time record when unticking a completed date

drop function if exists public.rpc_toggle_habit(uuid, date, boolean);

create or replace function public.rpc_toggle_habit(
  p_habit_id uuid,
  p_local_date date,
  p_done boolean,
  p_today date default current_date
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
  v_prev_best integer := 0;
  v_done_today boolean := false;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select h.best_streak
  into v_prev_best
  from public.habits h
  where h.id = p_habit_id and h.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Habit not found';
  end if;

  if p_done then
    insert into public.habit_logs (habit_id, user_id, completed_date)
    values (p_habit_id, v_user_id, p_local_date)
    on conflict on constraint habit_logs_unique_per_day do nothing;
  else
    delete from public.habit_logs hl
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
      and hl.completed_date = p_local_date;
  end if;

  select exists(
    select 1 from public.habit_logs hl
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
      and hl.completed_date = p_today
  ) into v_done_today;

  v_anchor := case when v_done_today then p_today else p_today - 1 end;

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

  with ordered as (
    select
      hl.completed_date,
      hl.completed_date - (row_number() over (order by hl.completed_date))::integer as grp
    from public.habit_logs hl
    where hl.habit_id = p_habit_id
      and hl.user_id = v_user_id
  ),
  runs as (
    select count(*)::integer as run_len
    from ordered
    group by grp
  )
  select coalesce(max(run_len), 0) into v_best from runs;

  v_best := greatest(coalesce(v_prev_best, 0), v_best, v_streak);

  update public.habits h
  set
    current_streak = v_streak,
    best_streak = greatest(h.best_streak, v_best)
  where h.id = p_habit_id and h.user_id = v_user_id;

  return query select p_habit_id, v_streak, v_best, v_done_today;
end;
$$;
