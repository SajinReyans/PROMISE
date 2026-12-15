-- PROMISE Row-Level Security Policies
-- Enforces strict per-user ownership via auth.uid() across all 13 tables.

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.water_logs enable row level security;
alter table public.fitness_plans enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.expense_budgets enable row level security;
alter table public.expense_categories enable row level security;
alter table public.expense_transactions enable row level security;
alter table public.books enable row level security;
alter table public.sleep_logs enable row level security;

-- profiles (owner column is id)
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using (id = auth.uid());

-- tasks
create policy "tasks_select_own" on public.tasks
  for select to authenticated using (user_id = auth.uid());
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated with check (user_id = auth.uid());
create policy "tasks_update_own" on public.tasks
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated using (user_id = auth.uid());

-- habits
create policy "habits_select_own" on public.habits
  for select to authenticated using (user_id = auth.uid());
create policy "habits_insert_own" on public.habits
  for insert to authenticated with check (user_id = auth.uid());
create policy "habits_update_own" on public.habits
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "habits_delete_own" on public.habits
  for delete to authenticated using (user_id = auth.uid());

-- habit_logs (verifies both user_id and parent habit ownership)
create policy "habit_logs_select_own" on public.habit_logs
  for select to authenticated using (user_id = auth.uid());
create policy "habit_logs_insert_own" on public.habit_logs
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = auth.uid()
    )
  );
create policy "habit_logs_update_own" on public.habit_logs
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = auth.uid()
    )
  );
create policy "habit_logs_delete_own" on public.habit_logs
  for delete to authenticated using (user_id = auth.uid());

-- water_logs
create policy "water_logs_select_own" on public.water_logs
  for select to authenticated using (user_id = auth.uid());
create policy "water_logs_insert_own" on public.water_logs
  for insert to authenticated with check (user_id = auth.uid());
create policy "water_logs_update_own" on public.water_logs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "water_logs_delete_own" on public.water_logs
  for delete to authenticated using (user_id = auth.uid());

-- fitness_plans
create policy "fitness_plans_select_own" on public.fitness_plans
  for select to authenticated using (user_id = auth.uid());
create policy "fitness_plans_insert_own" on public.fitness_plans
  for insert to authenticated with check (user_id = auth.uid());
create policy "fitness_plans_update_own" on public.fitness_plans
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "fitness_plans_delete_own" on public.fitness_plans
  for delete to authenticated using (user_id = auth.uid());

-- exercises
create policy "exercises_select_own" on public.exercises
  for select to authenticated using (user_id = auth.uid());
create policy "exercises_insert_own" on public.exercises
  for insert to authenticated with check (user_id = auth.uid());
create policy "exercises_update_own" on public.exercises
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "exercises_delete_own" on public.exercises
  for delete to authenticated using (user_id = auth.uid());

-- workout_sets (verifies both user_id and parent exercise ownership)
create policy "workout_sets_select_own" on public.workout_sets
  for select to authenticated using (user_id = auth.uid());
create policy "workout_sets_insert_own" on public.workout_sets
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and e.user_id = auth.uid()
    )
  );
create policy "workout_sets_update_own" on public.workout_sets
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and e.user_id = auth.uid()
    )
  );
create policy "workout_sets_delete_own" on public.workout_sets
  for delete to authenticated using (user_id = auth.uid());

-- expense_budgets
create policy "expense_budgets_select_own" on public.expense_budgets
  for select to authenticated using (user_id = auth.uid());
create policy "expense_budgets_insert_own" on public.expense_budgets
  for insert to authenticated with check (user_id = auth.uid());
create policy "expense_budgets_update_own" on public.expense_budgets
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "expense_budgets_delete_own" on public.expense_budgets
  for delete to authenticated using (user_id = auth.uid());

-- expense_categories
create policy "expense_categories_select_own" on public.expense_categories
  for select to authenticated using (user_id = auth.uid());
create policy "expense_categories_insert_own" on public.expense_categories
  for insert to authenticated with check (user_id = auth.uid());
create policy "expense_categories_update_own" on public.expense_categories
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "expense_categories_delete_own" on public.expense_categories
  for delete to authenticated using (user_id = auth.uid());

-- expense_transactions (verifies both user_id and parent category ownership)
create policy "expense_transactions_select_own" on public.expense_transactions
  for select to authenticated using (user_id = auth.uid());
create policy "expense_transactions_insert_own" on public.expense_transactions
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.expense_categories c
      where c.id = category_id and c.user_id = auth.uid()
    )
  );
create policy "expense_transactions_update_own" on public.expense_transactions
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.expense_categories c
      where c.id = category_id and c.user_id = auth.uid()
    )
  );
create policy "expense_transactions_delete_own" on public.expense_transactions
  for delete to authenticated using (user_id = auth.uid());

-- books
create policy "books_select_own" on public.books
  for select to authenticated using (user_id = auth.uid());
create policy "books_insert_own" on public.books
  for insert to authenticated with check (user_id = auth.uid());
create policy "books_update_own" on public.books
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "books_delete_own" on public.books
  for delete to authenticated using (user_id = auth.uid());

-- sleep_logs
create policy "sleep_logs_select_own" on public.sleep_logs
  for select to authenticated using (user_id = auth.uid());
create policy "sleep_logs_insert_own" on public.sleep_logs
  for insert to authenticated with check (user_id = auth.uid());
create policy "sleep_logs_update_own" on public.sleep_logs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "sleep_logs_delete_own" on public.sleep_logs
  for delete to authenticated using (user_id = auth.uid());
