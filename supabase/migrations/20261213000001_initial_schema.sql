-- PROMISE Initial Database Schema
-- Compatible with Supabase PostgreSQL (auth.users + RLS)

create extension if not exists pgcrypto;

-- ============================================================================
-- A. profiles
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  timezone text not null default '',
  currency text not null default '₹',
  water_goal_ml integer not null default 2500 check (water_goal_ml >= 1000),
  sleep_goal_hours numeric(3, 1) not null default 8.0 check (sleep_goal_hours >= 5.0 and sleep_goal_hours <= 10.0),
  books_goal_this_year integer not null default 12 check (books_goal_this_year >= 1),
  reduced_motion boolean not null default false,
  active_modules jsonb not null default '{"tasks":true,"habits":true,"fitness":true,"expenses":true,"books":true,"water":true,"sleep":true}'::jsonb,
  last_active_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_active_modules_object check (jsonb_typeof(active_modules) = 'object')
);

-- ============================================================================
-- B. tasks
-- ============================================================================
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  priority text not null check (priority in ('HIGH', 'MEDIUM', 'LOW')),
  due_time text not null default 'TODAY',
  completed boolean not null default false,
  completed_at timestamptz,
  sort_order bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_order
  on public.tasks (user_id, sort_order asc, created_at desc);

create index if not exists idx_tasks_user_completed
  on public.tasks (user_id, completed);

-- ============================================================================
-- C. habits
-- ============================================================================
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= current_streak),
  created_at timestamptz not null default now(),
  constraint habits_id_user_unique unique (id, user_id)
);

create index if not exists idx_habits_user_created
  on public.habits (user_id, created_at asc);

-- ============================================================================
-- D. habit_logs
-- ============================================================================
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_date date not null,
  created_at timestamptz not null default now(),
  constraint habit_logs_unique_per_day unique (habit_id, completed_date),
  constraint habit_logs_habit_owner_fk foreign key (habit_id, user_id)
    references public.habits(id, user_id) on delete cascade
);

create index if not exists idx_habit_logs_user_date
  on public.habit_logs (user_id, completed_date desc);

-- ============================================================================
-- E. water_logs
-- ============================================================================
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_ml integer not null check (amount_ml > 0),
  local_date date not null,
  logged_at timestamptz not null default now()
);

create index if not exists idx_water_logs_user_date
  on public.water_logs (user_id, local_date desc, logged_at desc);

-- ============================================================================
-- F. fitness_plans
-- ============================================================================
create table if not exists public.fitness_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  next_session text not null default '',
  last_workout text not null default '',
  week_goal integer not null default 4 check (week_goal >= 1),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- G. exercises
-- ============================================================================
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  pr_kg numeric(7, 2) not null default 0 check (pr_kg >= 0),
  last_top_load_kg numeric(7, 2) not null default 0 check (last_top_load_kg >= 0),
  last_top_reps integer not null default 0 check (last_top_reps >= 0),
  last_logged_at timestamptz not null default now(),
  constraint exercises_unique_name_per_user unique (user_id, name),
  constraint exercises_id_user_unique unique (id, user_id)
);

create index if not exists idx_exercises_user_recent
  on public.exercises (user_id, last_logged_at desc);

-- ============================================================================
-- H. workout_sets
-- ============================================================================
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null,
  load_kg numeric(7, 2) not null check (load_kg >= 0),
  reps integer not null check (reps > 0),
  local_date date not null,
  logged_at timestamptz not null default now(),
  constraint workout_sets_exercise_owner_fk foreign key (exercise_id, user_id)
    references public.exercises(id, user_id) on delete cascade
);

create index if not exists idx_workout_sets_user_date
  on public.workout_sets (user_id, local_date desc, logged_at desc);

create index if not exists idx_workout_sets_exercise
  on public.workout_sets (exercise_id, local_date desc);

-- ============================================================================
-- I. expense_budgets
-- ============================================================================
create table if not exists public.expense_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  year_month text not null check (year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  month_budget numeric(12, 2) not null default 0 check (month_budget >= 0),
  constraint expense_budgets_unique_month unique (user_id, year_month)
);

create index if not exists idx_expense_budgets_user_month
  on public.expense_budgets (user_id, year_month desc);

-- ============================================================================
-- J. expense_categories
-- ============================================================================
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  sort_order integer not null default 0,
  constraint expense_categories_unique_name unique (user_id, name),
  constraint expense_categories_id_user_unique unique (id, user_id)
);

create index if not exists idx_expense_categories_user_sort
  on public.expense_categories (user_id, sort_order asc);

-- ============================================================================
-- K. expense_transactions
-- ============================================================================
create table if not exists public.expense_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null,
  description text not null check (char_length(trim(description)) > 0),
  amount numeric(12, 2) not null check (amount > 0),
  local_date date not null,
  occurred_at timestamptz not null default now(),
  constraint expense_transactions_category_owner_fk foreign key (category_id, user_id)
    references public.expense_categories(id, user_id) on delete restrict
);

create index if not exists idx_expense_transactions_user_occurred
  on public.expense_transactions (user_id, occurred_at desc);

create index if not exists idx_expense_transactions_user_date
  on public.expense_transactions (user_id, local_date desc);

create index if not exists idx_expense_transactions_category
  on public.expense_transactions (category_id, local_date desc);

-- ============================================================================
-- L. books
-- ============================================================================
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  author text not null check (char_length(trim(author)) > 0),
  total_pages integer not null check (total_pages >= 1),
  current_page integer not null default 0 check (current_page >= 0 and current_page <= total_pages),
  status text not null check (status in ('PLANNED', 'READING', 'COMPLETED')),
  started_date date,
  completed_at timestamptz,
  shelf_order bigint not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_books_one_reading_per_user
  on public.books (user_id)
  where status = 'READING';

create index if not exists idx_books_user_status_order
  on public.books (user_id, status, shelf_order asc, created_at desc);

create index if not exists idx_books_user_completed
  on public.books (user_id, completed_at desc)
  where status = 'COMPLETED';

-- ============================================================================
-- M. sleep_logs
-- ============================================================================
create table if not exists public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  bed_minutes smallint not null check (bed_minutes >= 0 and bed_minutes <= 1439),
  wake_minutes smallint not null check (wake_minutes >= 0 and wake_minutes <= 1439),
  duration_hours numeric(4, 1) not null check (duration_hours > 0 and duration_hours < 24),
  sleep_score smallint not null check (sleep_score >= 0 and sleep_score <= 100),
  created_at timestamptz not null default now(),
  constraint sleep_logs_distinct_times check (bed_minutes <> wake_minutes)
);

create index if not exists idx_sleep_logs_user_date
  on public.sleep_logs (user_id, local_date desc, created_at desc);
