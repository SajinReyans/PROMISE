-- Fix: importing local data twice duplicated records

alter table public.profiles add column if not exists local_migrated_at timestamptz;

create or replace function public.rpc_migrate_local_state(
  p_payload jsonb,
  p_local_date date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_user jsonb := coalesce(p_payload -> 'user', '{}'::jsonb);
  v_elem jsonb;
  v_idx integer;
  v_habit_id uuid;
  v_streak integer;
  v_done boolean;
  v_anchor date;
  v_step integer;
  v_cat_id uuid;
  v_ex_id uuid;
  v_ex_name text;
  v_year_month text := to_char(p_local_date, 'YYYY-MM');
  v_month_budget numeric;
  v_has_reading boolean;
  v_cur_book jsonb := p_payload -> 'books' -> 'currentlyReading';
  v_bed_min smallint;
  v_wake_min smallint;
  v_hours numeric(4,1);
  v_score smallint;
  v_sleep_goal numeric(3,1);
  v_migrated_counts jsonb := '{}'::jsonb;
  v_tasks_count integer := 0;
  v_habits_count integer := 0;
  v_water_count integer := 0;
  v_sets_count integer := 0;
  v_tx_count integer := 0;
  v_books_count integer := 0;
  v_sleep_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  -- Ensure defaults exist
  insert into public.profiles (id) values (v_user_id) on conflict (id) do nothing;

  -- Import only once. The row lock makes a simultaneous second call wait, then skip.
  perform 1 from public.profiles p
  where p.id = v_user_id and p.local_migrated_at is null
  for update;

  if not found then
    return jsonb_build_object(
      'tasks', 0, 'habits', 0, 'water_logs', 0, 'workout_sets', 0,
      'expense_transactions', 0, 'books', 0, 'sleep_logs', 0, 'skipped', true
    );
  end if;
  insert into public.fitness_plans (user_id) values (v_user_id) on conflict (user_id) do nothing;
  perform public.seed_default_expense_categories(v_user_id);

  -- 1. Profile & preferences (preserve existing remote values if already customized, otherwise adopt local)
  update public.profiles p
  set
    name = case when p.name = '' then coalesce(trim(v_user ->> 'name'), '') else p.name end,
    timezone = case when p.timezone = '' then coalesce(v_user ->> 'timezone', '') else p.timezone end,
    currency = coalesce(nullif(v_user ->> 'currency', ''), p.currency),
    water_goal_ml = greatest(1000, coalesce((v_user ->> 'waterGoalMl')::integer, p.water_goal_ml)),
    sleep_goal_hours = least(10.0, greatest(5.0, coalesce((v_user ->> 'sleepGoalHours')::numeric(3,1), p.sleep_goal_hours))),
    books_goal_this_year = greatest(1, coalesce((p_payload -> 'books' ->> 'goalThisYear')::integer, p.books_goal_this_year)),
    reduced_motion = coalesce((v_user ->> 'reducedMotion')::boolean, p.reduced_motion),
    active_modules = coalesce(v_user -> 'activeModules', p.active_modules),
    last_active_date = coalesce(p_local_date, p.last_active_date)
  where p.id = v_user_id
  returning sleep_goal_hours into v_sleep_goal;

  -- 2. Tasks
  if jsonb_typeof(p_payload -> 'tasks') = 'array' then
    v_idx := 0;
    for v_elem in select * from jsonb_array_elements(p_payload -> 'tasks') loop
      v_idx := v_idx + 1;
      if char_length(trim(coalesce(v_elem ->> 'title', ''))) > 0 then
        if not exists (
          select 1 from public.tasks t
          where t.user_id = v_user_id
            and t.title = upper(trim(v_elem ->> 'title'))
            and t.category = upper(trim(coalesce(v_elem ->> 'category', 'FOCUS')))
            and t.due_time = upper(trim(coalesce(v_elem ->> 'dueTime', 'TODAY')))
        ) then
          insert into public.tasks (
            user_id, title, category, priority, due_time, completed, completed_at, sort_order
          )
          values (
            v_user_id,
            upper(trim(v_elem ->> 'title')),
            upper(trim(coalesce(v_elem ->> 'category', 'FOCUS'))),
            case
              when upper(coalesce(v_elem ->> 'priority', 'MEDIUM')) in ('HIGH', 'MEDIUM', 'LOW')
                then upper(v_elem ->> 'priority')
              else 'MEDIUM'
            end,
            coalesce(nullif(upper(trim(v_elem ->> 'dueTime')), ''), 'TODAY'),
            coalesce((v_elem ->> 'completed')::boolean, false),
            case when coalesce((v_elem ->> 'completed')::boolean, false) then now() else null end,
            v_idx
          );
          v_tasks_count := v_tasks_count + 1;
        end if;
      end if;
    end loop;
  end if;

  -- 3. Habits + backfilled habit_logs matching existing streak
  if jsonb_typeof(p_payload -> 'habits') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_payload -> 'habits') loop
      if char_length(trim(coalesce(v_elem ->> 'title', ''))) > 0 then
        select h.id into v_habit_id
        from public.habits h
        where h.user_id = v_user_id
          and h.title = upper(trim(v_elem ->> 'title'))
        limit 1;

        v_streak := greatest(0, coalesce((v_elem ->> 'streak')::integer, 0));
        v_done := coalesce((v_elem ->> 'doneToday')::boolean, false);

        if v_habit_id is null then
          insert into public.habits (
            user_id, title, category, current_streak, best_streak
          )
          values (
            v_user_id,
            upper(trim(v_elem ->> 'title')),
            upper(trim(coalesce(v_elem ->> 'category', 'HEALTH'))),
            v_streak,
            greatest(v_streak, coalesce((v_elem ->> 'bestStreak')::integer, 0))
          )
          returning id into v_habit_id;
          v_habits_count := v_habits_count + 1;
        end if;

        if v_streak > 0 then
          v_anchor := case when v_done then p_local_date else p_local_date - 1 end;
          for v_step in 0 .. (least(v_streak, 365) - 1) loop
            insert into public.habit_logs (habit_id, user_id, completed_date)
            values (v_habit_id, v_user_id, v_anchor - v_step)
            on conflict (habit_id, completed_date) do nothing;
          end loop;
        end if;
      end if;
    end loop;
  end if;

  -- 4. Water logs (for local date)
  if jsonb_typeof(p_payload -> 'water' -> 'logs') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_payload -> 'water' -> 'logs') loop
      if coalesce((v_elem ->> 'amount')::integer, 0) > 0 then
        insert into public.water_logs (user_id, amount_ml, local_date, logged_at)
        values (v_user_id, (v_elem ->> 'amount')::integer, p_local_date, now());
        v_water_count := v_water_count + 1;
      end if;
    end loop;
  end if;

  -- 5. Fitness plan, exercises, and sets
  update public.fitness_plans fp
  set
    next_session = case when fp.next_session = '' then upper(trim(coalesce(p_payload -> 'fitness' ->> 'nextSession', ''))) else fp.next_session end,
    last_workout = case when fp.last_workout = '' then upper(trim(coalesce(p_payload -> 'fitness' ->> 'lastWorkout', ''))) else fp.last_workout end,
    week_goal = greatest(1, coalesce((p_payload -> 'fitness' ->> 'weekGoal')::integer, fp.week_goal))
  where fp.user_id = v_user_id;

  if jsonb_typeof(p_payload -> 'fitness' -> 'recentExercises') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_payload -> 'fitness' -> 'recentExercises') loop
      v_ex_name := upper(trim(coalesce(v_elem ->> 'name', '')));
      if char_length(v_ex_name) > 0 then
        insert into public.exercises (user_id, name, pr_kg, last_top_load_kg, last_top_reps)
        values (
          v_user_id,
          v_ex_name,
          greatest(0, coalesce(nullif(regexp_replace(coalesce(v_elem ->> 'pr', '0'), '[^0-9.]', '', 'g'), '')::numeric, 0)),
          0,
          0
        )
        on conflict (user_id, name) do update
        set pr_kg = greatest(public.exercises.pr_kg, excluded.pr_kg);
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_payload -> 'fitness' -> 'sets') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_payload -> 'fitness' -> 'sets') loop
      v_ex_name := upper(trim(coalesce(v_elem ->> 'exercise', '')));
      if char_length(v_ex_name) > 0 and coalesce((v_elem ->> 'reps')::integer, 0) > 0 then
        perform public.rpc_log_workout_set(
          null,
          v_ex_name,
          greatest(0, coalesce((v_elem ->> 'loadKg')::numeric, 0)),
          (v_elem ->> 'reps')::integer,
          coalesce(nullif(v_elem ->> 'date', '')::date, p_local_date),
          now()
        );
        v_sets_count := v_sets_count + 1;
      end if;
    end loop;
  end if;

  -- 6. Expense budget, categories & transactions
  v_month_budget := greatest(0, coalesce((p_payload -> 'expenses' ->> 'monthBudget')::numeric, 0));
  if v_month_budget > 0 then
    insert into public.expense_budgets (user_id, year_month, month_budget)
    values (v_user_id, v_year_month, v_month_budget)
    on conflict (user_id, year_month) do update
    set month_budget = greatest(public.expense_budgets.month_budget, excluded.month_budget);
  end if;

  if jsonb_typeof(p_payload -> 'expenses' -> 'categories') = 'array' then
    v_idx := 0;
    for v_elem in select * from jsonb_array_elements(p_payload -> 'expenses' -> 'categories') loop
      if char_length(trim(coalesce(v_elem ->> 'name', ''))) > 0 then
        insert into public.expense_categories (user_id, name, budget, sort_order)
        values (
          v_user_id,
          upper(trim(v_elem ->> 'name')),
          greatest(0, coalesce((v_elem ->> 'budget')::numeric, 0)),
          v_idx
        )
        on conflict (user_id, name) do update
        set budget = greatest(public.expense_categories.budget, excluded.budget);
        v_idx := v_idx + 1;
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_payload -> 'expenses' -> 'transactions') = 'array' then
    for v_elem in select * from jsonb_array_elements(p_payload -> 'expenses' -> 'transactions') loop
      if coalesce((v_elem ->> 'amount')::numeric, 0) > 0 and char_length(trim(coalesce(v_elem ->> 'desc', ''))) > 0 then
        select c.id into v_cat_id
        from public.expense_categories c
        where c.user_id = v_user_id and c.name = upper(trim(coalesce(v_elem ->> 'category', 'OTHER')))
        limit 1;

        if v_cat_id is null then
          select c.id into v_cat_id
          from public.expense_categories c
          where c.user_id = v_user_id and c.name = 'OTHER'
          limit 1;
        end if;

        if v_cat_id is not null then
          insert into public.expense_transactions (
            user_id, category_id, description, amount, local_date, occurred_at
          )
          values (
            v_user_id,
            v_cat_id,
            upper(trim(v_elem ->> 'desc')),
            (v_elem ->> 'amount')::numeric,
            p_local_date,
            now()
          );
          v_tx_count := v_tx_count + 1;
        end if;
      end if;
    end loop;
  end if;

  -- 7. Books (currentlyReading + shelf)
  select exists(
    select 1 from public.books b where b.user_id = v_user_id and b.status = 'READING'
  ) into v_has_reading;

  if jsonb_typeof(v_cur_book) = 'object' and char_length(trim(coalesce(v_cur_book ->> 'title', ''))) > 0 then
    insert into public.books (
      user_id, title, author, total_pages, current_page, status, started_date, shelf_order
    )
    values (
      v_user_id,
      upper(trim(v_cur_book ->> 'title')),
      upper(trim(coalesce(v_cur_book ->> 'author', 'UNKNOWN'))),
      greatest(1, coalesce((v_cur_book ->> 'totalPages')::integer, 1)),
      least(
        greatest(1, coalesce((v_cur_book ->> 'totalPages')::integer, 1)),
        greatest(0, coalesce((v_cur_book ->> 'currentPage')::integer, 0))
      ),
      case when v_has_reading then 'PLANNED' else 'READING' end,
      p_local_date,
      0
    );
    v_books_count := v_books_count + 1;
  end if;

  if jsonb_typeof(p_payload -> 'books' -> 'shelf') = 'array' then
    v_idx := 1;
    for v_elem in select * from jsonb_array_elements(p_payload -> 'books' -> 'shelf') loop
      if char_length(trim(coalesce(v_elem ->> 'title', ''))) > 0 then
        insert into public.books (
          user_id, title, author, total_pages, current_page, status, completed_at, shelf_order
        )
        values (
          v_user_id,
          upper(trim(v_elem ->> 'title')),
          upper(trim(coalesce(v_elem ->> 'author', 'UNKNOWN'))),
          greatest(1, coalesce((v_elem ->> 'pages')::integer, 1)),
          case when upper(coalesce(v_elem ->> 'status', 'PLANNED')) = 'COMPLETED'
            then greatest(1, coalesce((v_elem ->> 'pages')::integer, 1))
            else 0
          end,
          case when upper(coalesce(v_elem ->> 'status', 'PLANNED')) = 'COMPLETED'
            then 'COMPLETED'
            else 'PLANNED'
          end,
          case when upper(coalesce(v_elem ->> 'status', 'PLANNED')) = 'COMPLETED'
            then now()
            else null
          end,
          v_idx
        );
        v_idx := v_idx + 1;
        v_books_count := v_books_count + 1;
      end if;
    end loop;
  end if;

  -- 8. Sleep logs (history array)
  if jsonb_typeof(p_payload -> 'sleep' -> 'history') = 'array' then
    v_idx := 0;
    for v_elem in select * from jsonb_array_elements(p_payload -> 'sleep' -> 'history') loop
      v_hours := least(23.9, greatest(0.1, coalesce((v_elem ->> 'hours')::numeric(4,1), 0)));
      if v_hours > 0 then
        v_bed_min := 1380; -- 23:00 fallback when only duration exists in legacy history
        v_wake_min := ((v_bed_min + round(v_hours * 60)::integer) % 1440)::smallint;
        if v_bed_min <> v_wake_min then
          v_score := least(100, greatest(0, round(least(1.0, v_hours / greatest(1.0, v_sleep_goal)) * 100)::smallint));
          insert into public.sleep_logs (
            user_id, local_date, bed_minutes, wake_minutes, duration_hours, sleep_score
          )
          values (
            v_user_id,
            p_local_date - (jsonb_array_length(p_payload -> 'sleep' -> 'history') - 1 - v_idx),
            v_bed_min,
            v_wake_min,
            v_hours,
            v_score
          );
          v_sleep_count := v_sleep_count + 1;
        end if;
      end if;
      v_idx := v_idx + 1;
    end loop;
  end if;

  v_migrated_counts := jsonb_build_object(
    'tasks', v_tasks_count,
    'habits', v_habits_count,
    'water_logs', v_water_count,
    'workout_sets', v_sets_count,
    'expense_transactions', v_tx_count,
    'books', v_books_count,
    'sleep_logs', v_sleep_count
  );

  update public.profiles set local_migrated_at = now() where id = v_user_id;

  return v_migrated_counts;
end;
$$;