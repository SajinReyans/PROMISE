-- PROMISE Phase 2 Migration:
-- 1. Profile avatar reference (`avatar_path`) & private `profile-avatars` Storage bucket + RLS
-- 2. Custom Workout Split tables (`workout_split_days`, `workout_split_exercises`) + RLS + RPC
-- 3. Historical habit toggle streak recomputation (`rpc_toggle_habit` with `p_today`)
-- 4. Workout set editing (`rpc_update_workout_set`)
-- 5. Complete transactional reset (`rpc_reset_user_data`) covering Phase 2 tables

-- ============================================================================
-- 1. Profiles: avatar_path reference
-- ============================================================================
alter table public.profiles
  add column if not exists avatar_path text;

-- ============================================================================
-- 2. Supabase Storage: private `profile-avatars` bucket & user-isolated policies
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  5242880, -- 5 MB max
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profile_avatars_select_own" on storage.objects;
create policy "profile_avatars_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "profile_avatars_insert_own" on storage.objects;
create policy "profile_avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "profile_avatars_update_own" on storage.objects;
create policy "profile_avatars_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "profile_avatars_delete_own" on storage.objects;
create policy "profile_avatars_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 3. Custom Workout Split tables
-- ============================================================================
create table if not exists public.workout_split_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_of_week smallint not null check (day_of_week >= 0 and day_of_week <= 6),
  workout_name text not null default '',
  is_rest_day boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint workout_split_days_unique_day unique (user_id, day_of_week),
  constraint workout_split_days_id_user_unique unique (id, user_id)
);

create index if not exists idx_workout_split_days_user_day
  on public.workout_split_days (user_id, day_of_week asc);

drop trigger if exists trg_workout_split_days_updated_at on public.workout_split_days;
create trigger trg_workout_split_days_updated_at
  before update on public.workout_split_days
  for each row execute function public.set_updated_at();

create table if not exists public.workout_split_exercises (
  id uuid primary key default gen_random_uuid(),
  split_day_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_name text not null check (char_length(trim(exercise_name)) > 0),
  target_sets integer not null default 3 check (target_sets >= 1 and target_sets <= 50),
  target_reps integer not null default 10 check (target_reps >= 1 and target_reps <= 500),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint workout_split_exercises_day_owner_fk foreign key (split_day_id, user_id)
    references public.workout_split_days(id, user_id) on delete cascade
);

create index if not exists idx_workout_split_exercises_day_order
  on public.workout_split_exercises (split_day_id, sort_order asc, created_at asc);

create index if not exists idx_workout_split_exercises_user
  on public.workout_split_exercises (user_id);

alter table public.workout_split_days enable row level security;
alter table public.workout_split_exercises enable row level security;

drop policy if exists "workout_split_days_select_own" on public.workout_split_days;
create policy "workout_split_days_select_own" on public.workout_split_days
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "workout_split_days_insert_own" on public.workout_split_days;
create policy "workout_split_days_insert_own" on public.workout_split_days
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "workout_split_days_update_own" on public.workout_split_days;
create policy "workout_split_days_update_own" on public.workout_split_days
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "workout_split_days_delete_own" on public.workout_split_days;
create policy "workout_split_days_delete_own" on public.workout_split_days
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "workout_split_exercises_select_own" on public.workout_split_exercises;
create policy "workout_split_exercises_select_own" on public.workout_split_exercises
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "workout_split_exercises_insert_own" on public.workout_split_exercises;
create policy "workout_split_exercises_insert_own" on public.workout_split_exercises
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.workout_split_days d
      where d.id = split_day_id and d.user_id = auth.uid()
    )
  );

drop policy if exists "workout_split_exercises_update_own" on public.workout_split_exercises;
create policy "workout_split_exercises_update_own" on public.workout_split_exercises
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.workout_split_days d
      where d.id = split_day_id and d.user_id = auth.uid()
    )
  );

drop policy if exists "workout_split_exercises_delete_own" on public.workout_split_exercises;
create policy "workout_split_exercises_delete_own" on public.workout_split_exercises
  for delete to authenticated using (user_id = auth.uid());

-- ============================================================================
-- 4. Transactional RPC: Save 7-day Workout Split
-- ============================================================================
create or replace function public.rpc_save_workout_split(p_days jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_day jsonb;
  v_ex jsonb;
  v_dow smallint;
  v_day_id uuid;
  v_name text;
  v_rest boolean;
  v_idx integer;
  v_ex_id uuid;
  v_keep_ex_ids uuid[] := '{}';
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if jsonb_typeof(p_days) <> 'array' then
    raise exception 'p_days must be a JSON array';
  end if;

  for v_day in select * from jsonb_array_elements(p_days) loop
    v_dow := (v_day ->> 'dayOfWeek')::smallint;
    if v_dow < 0 or v_dow > 6 then
      raise exception 'Invalid dayOfWeek: %', v_dow;
    end if;

    v_rest := coalesce((v_day ->> 'isRestDay')::boolean, false);
    v_name := upper(trim(coalesce(v_day ->> 'workoutName', '')));

    insert into public.workout_split_days (user_id, day_of_week, workout_name, is_rest_day)
    values (v_user_id, v_dow, v_name, v_rest)
    on conflict (user_id, day_of_week) do update
    set
      workout_name = excluded.workout_name,
      is_rest_day = excluded.is_rest_day
    returning id into v_day_id;

    v_keep_ex_ids := '{}';
    if not v_rest and jsonb_typeof(v_day -> 'exercises') = 'array' then
      v_idx := 0;
      for v_ex in select * from jsonb_array_elements(v_day -> 'exercises') loop
        if char_length(trim(coalesce(v_ex ->> 'exerciseName', ''))) > 0 then
          v_ex_id := coalesce(nullif(v_ex ->> 'id', '')::uuid, gen_random_uuid());
          insert into public.workout_split_exercises (
            id, split_day_id, user_id, exercise_name, target_sets, target_reps, sort_order
          )
          values (
            v_ex_id,
            v_day_id,
            v_user_id,
            upper(trim(v_ex ->> 'exerciseName')),
            greatest(1, least(50, coalesce((v_ex ->> 'targetSets')::integer, 3))),
            greatest(1, least(500, coalesce((v_ex ->> 'targetReps')::integer, 10))),
            v_idx
          )
          on conflict (id) do update
          set
            split_day_id = excluded.split_day_id,
            exercise_name = excluded.exercise_name,
            target_sets = excluded.target_sets,
            target_reps = excluded.target_reps,
            sort_order = excluded.sort_order
          where public.workout_split_exercises.user_id = v_user_id;

          v_keep_ex_ids := array_append(v_keep_ex_ids, v_ex_id);
          v_idx := v_idx + 1;
        end if;
      end loop;
    end if;

    delete from public.workout_split_exercises e
    where e.split_day_id = v_day_id
      and e.user_id = v_user_id
      and not (e.id = any(v_keep_ex_ids));
  end loop;
end;
$$;

-- ============================================================================
-- 5. Updated Habit Toggle RPC (supports historical dates & recomputes best_streak)
-- ============================================================================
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
  v_done_today boolean := false;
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

  v_best := greatest(v_best, v_streak);

  update public.habits h
  set
    current_streak = v_streak,
    best_streak = v_best
  where h.id = p_habit_id and h.user_id = v_user_id;

  return query select p_habit_id, v_streak, v_best, v_done_today;
end;
$$;

-- ============================================================================
-- 6. Transactional RPC: Edit Completed Workout Set & Recompute Exercise PR
-- ============================================================================
create or replace function public.rpc_update_workout_set(
  p_set_id uuid,
  p_load_kg numeric,
  p_reps integer
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_ex_id uuid;
  v_max_pr numeric;
  v_last_load numeric;
  v_last_reps integer;
  v_last_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  update public.workout_sets ws
  set
    load_kg = greatest(0, p_load_kg),
    reps = greatest(1, p_reps)
  where ws.id = p_set_id and ws.user_id = v_user_id
  returning ws.exercise_id into v_ex_id;

  if v_ex_id is null then
    raise exception 'Workout set not found';
  end if;

  select max(ws.load_kg) into v_max_pr
  from public.workout_sets ws
  where ws.exercise_id = v_ex_id and ws.user_id = v_user_id;

  select ws.load_kg, ws.reps, ws.logged_at
  into v_last_load, v_last_reps, v_last_at
  from public.workout_sets ws
  where ws.exercise_id = v_ex_id and ws.user_id = v_user_id
  order by ws.logged_at desc
  limit 1;

  update public.exercises e
  set
    pr_kg = coalesce(v_max_pr, 0),
    last_top_load_kg = coalesce(v_last_load, 0),
    last_top_reps = coalesce(v_last_reps, 0),
    last_logged_at = coalesce(v_last_at, e.last_logged_at)
  where e.id = v_ex_id and e.user_id = v_user_id;
end;
$$;

-- ============================================================================
-- 7. Complete Transactional Reset RPC (clears Phase 2 split tables & avatar too)
-- ============================================================================
create or replace function public.rpc_reset_user_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.tasks where user_id = v_user_id;
  delete from public.habit_logs where user_id = v_user_id;
  delete from public.habits where user_id = v_user_id;
  delete from public.water_logs where user_id = v_user_id;
  delete from public.workout_split_exercises where user_id = v_user_id;
  delete from public.workout_split_days where user_id = v_user_id;
  delete from public.workout_sets where user_id = v_user_id;
  delete from public.exercises where user_id = v_user_id;
  delete from public.expense_transactions where user_id = v_user_id;
  delete from public.expense_budgets where user_id = v_user_id;
  delete from public.expense_categories where user_id = v_user_id;
  delete from public.books where user_id = v_user_id;
  delete from public.sleep_logs where user_id = v_user_id;

  insert into public.fitness_plans (user_id, next_session, last_workout, week_goal)
  values (v_user_id, '', '', 4)
  on conflict (user_id) do update
  set next_session = '', last_workout = '', week_goal = 4;

  perform public.seed_default_expense_categories(v_user_id);

  update public.profiles
  set
    name = '',
    timezone = '',
    currency = '₹',
    water_goal_ml = 2500,
    sleep_goal_hours = 8.0,
    books_goal_this_year = 12,
    reduced_motion = false,
    avatar_path = null,
    active_modules = '{"tasks":true,"habits":true,"fitness":true,"expenses":true,"books":true,"water":true,"sleep":true}'::jsonb,
    last_active_date = null,
    local_migrated_at = null
  where id = v_user_id;
end;
$$;
