-- PROMISE verification (Phase 1 + Phase 2). Run the whole file at once in Supabase SQL Editor.
-- Everything executes inside a rolled-back transaction so nothing is persisted.
-- It ends with a NOTICE/EXCEPTION summary report of passed vs failed checks.
begin;

create temp table results(n serial, name text, ok boolean, note text) on commit drop;
grant all on results to public;
grant all on sequence results_n_seq to public;

create function pg_temp.chk(p_name text, p_sql text) returns void language plpgsql as $f$
declare v boolean;
begin
  execute p_sql into v;
  insert into results(name, ok) values (p_name, coalesce(v, false));
exception when others then
  insert into results(name, ok, note) values (p_name, false, sqlerrm);
end $f$;

create function pg_temp.denied(p_name text, p_sql text) returns void language plpgsql as $f$
begin
  execute p_sql;
  insert into results(name, ok, note) values (p_name, false, 'was allowed');
exception
  when insufficient_privilege then insert into results(name, ok) values (p_name, true);
  when others then insert into results(name, ok, note) values (p_name, false, sqlerrm);
end $f$;

create function pg_temp.run(p_name text, p_sql text) returns void language plpgsql as $f$
begin
  execute p_sql;
exception when others then
  insert into results(name, ok, note) values (p_name, false, sqlerrm);
end $f$;

select pg_temp.chk('RLS is enabled on all 15 application tables', $q$
  select count(*) = 15 from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
  and relname in (
    'profiles','tasks','habits','habit_logs','water_logs','fitness_plans','exercises',
    'workout_sets','workout_split_days','workout_split_exercises',
    'expense_budgets','expense_categories','expense_transactions','books','sleep_logs'
  ) $q$);

select pg_temp.chk('profile-avatars bucket exists and is private', $q$
  select exists(select 1 from storage.buckets where id = 'profile-avatars' and public = false) $q$);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'alice@test.local', '{"name":"ALICE"}', now(), now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bob@test.local', '{"name":"BOB"}', now(), now())
on conflict (id) do nothing;

-- ===== Alice: features =====
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select pg_temp.chk('signup creates profile, plan, 5 categories', $q$
  select (select count(*) from profiles)=1 and (select count(*) from fitness_plans)=1 and (select count(*) from expense_categories)=5 $q$);

select pg_temp.run('setup rows', $q$
  insert into tasks(user_id,title,category,priority) values ('11111111-1111-1111-1111-111111111111','T','FOCUS','HIGH');
  insert into habits(id,user_id,title,category) values ('bbbbbbbb-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','H','HEALTH');
  insert into water_logs(user_id,amount_ml,local_date) values ('11111111-1111-1111-1111-111111111111',100,current_date);
  insert into expense_budgets(user_id,year_month,month_budget) values ('11111111-1111-1111-1111-111111111111',to_char(current_date,'YYYY-MM'),5000);
  insert into expense_transactions(user_id,category_id,description,amount,local_date)
    select '11111111-1111-1111-1111-111111111111',id,'X',250,current_date from expense_categories limit 1;
  insert into sleep_logs(id,user_id,local_date,bed_minutes,wake_minutes,duration_hours,sleep_score)
    values ('eeeeeeee-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111',current_date,1380,420,8,100);
  update profiles set books_goal_this_year = 24, avatar_path = '11111111-1111-1111-1111-111111111111/avatar.jpg' where id = auth.uid() $q$);

select pg_temp.chk('habit: yesterday gives streak 1', $q$
  select current_streak=1 from rpc_toggle_habit('bbbbbbbb-0000-0000-0000-000000000001', current_date-1, true, current_date) $q$);
select pg_temp.chk('habit: today gives streak 2', $q$
  select current_streak=2 from rpc_toggle_habit('bbbbbbbb-0000-0000-0000-000000000001', current_date, true, current_date) $q$);
select pg_temp.chk('habit: historical gap fill (2 days ago) gives streak 3', $q$
  select current_streak=3 and best_streak=3 from rpc_toggle_habit('bbbbbbbb-0000-0000-0000-000000000001', current_date-2, true, current_date) $q$);
select pg_temp.chk('habit: untick today gives streak 2, best stays 3', $q$
  select current_streak=2 and best_streak=3 and done_today=false from rpc_toggle_habit('bbbbbbbb-0000-0000-0000-000000000001', current_date, false, current_date) $q$);

select pg_temp.run('log and edit sets', $q$
  select rpc_log_workout_set('cccccccc-0000-0000-0000-000000000001','bench press',100,5,current_date, now() - interval '1 hour');
  select rpc_log_workout_set('cccccccc-0000-0000-0000-000000000002','BENCH PRESS',120,2,current_date, now());
  select rpc_update_workout_set('cccccccc-0000-0000-0000-000000000002', 130, 3) $q$);
select pg_temp.chk('workout: edited set updates PR to 130', $q$ select pr_kg=130 and last_top_load_kg=130 and last_top_reps=3 from exercises where name='BENCH PRESS' $q$);
select pg_temp.run('undo set', $q$ select rpc_delete_workout_set('cccccccc-0000-0000-0000-000000000002') $q$);
select pg_temp.chk('workout: undo restores PR 100', $q$ select pr_kg=100 and last_top_reps=5 from exercises where name='BENCH PRESS' $q$);

select pg_temp.run('save workout split', $q$
  select rpc_save_workout_split('[
    {"dayOfWeek":0,"workoutName":"PUSH","isRestDay":false,"exercises":[{"exerciseName":"BENCH PRESS","targetSets":3,"targetReps":10}]},
    {"dayOfWeek":1,"workoutName":"","isRestDay":true,"exercises":[]}
  ]'::jsonb) $q$);
select pg_temp.chk('workout split saved cleanly', $q$
  select (select count(*) from workout_split_days)=2 and (select count(*) from workout_split_exercises)=1 $q$);

select pg_temp.run('books', $q$
  select rpc_start_book('dddddddd-0000-0000-0000-000000000001','Dune','Herbert',500,current_date);
  update books set current_page=120 where id='dddddddd-0000-0000-0000-000000000001';
  select rpc_start_book('dddddddd-0000-0000-0000-000000000002','Emma','Austen',300,current_date) $q$);
select pg_temp.chk('books: one READING, old one keeps its page', $q$
  select (select count(*) from books where status='READING')=1
  and (select status='PLANNED' and current_page=120 from books where id='dddddddd-0000-0000-0000-000000000001') $q$);
select pg_temp.run('finish book', $q$ select rpc_finish_book('dddddddd-0000-0000-0000-000000000002') $q$);
select pg_temp.chk('books: finish sets last page', $q$ select status='COMPLETED' and current_page=300 from books where id='dddddddd-0000-0000-0000-000000000002' $q$);

-- ===== Bob: RLS isolation tests =====
set local "request.jwt.claims" = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

do $$
declare t text; col text; n int;
begin
  foreach t in array array[
    'profiles','tasks','habits','habit_logs','water_logs','fitness_plans','exercises',
    'workout_sets','workout_split_days','workout_split_exercises',
    'expense_budgets','expense_categories','expense_transactions','books','sleep_logs'
  ] loop
    col := case when t='profiles' then 'id' else 'user_id' end;
    perform pg_temp.chk('Bob cannot read '||t, format('select count(*)=0 from public.%I where %I=%L', t, col, '11111111-1111-1111-1111-111111111111'));
    begin
      execute format('update public.%I set %I=%I where %I=%L', t, col, col, col, '11111111-1111-1111-1111-111111111111');
      get diagnostics n = row_count;
      insert into results(name,ok) values ('Bob cannot update '||t, n=0);
      execute format('delete from public.%I where %I=%L', t, col, '11111111-1111-1111-1111-111111111111');
      get diagnostics n = row_count;
      insert into results(name,ok) values ('Bob cannot delete '||t, n=0);
    exception when others then
      insert into results(name,ok,note) values ('Bob write test on '||t, false, sqlerrm);
    end;
  end loop;
end $$;

select pg_temp.denied('Bob cannot insert a task as Alice', $q$ insert into tasks(user_id,title,category,priority) values ('11111111-1111-1111-1111-111111111111','EVIL','X','LOW') $q$);
select pg_temp.denied('Bob cannot log against Alice habit', $q$ insert into habit_logs(habit_id,user_id,completed_date) values ('bbbbbbbb-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222',current_date-9) $q$);
select pg_temp.denied('Bob cannot seed Alice categories', $q$ select seed_default_expense_categories('11111111-1111-1111-1111-111111111111') $q$);

set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';
select pg_temp.chk('logged-out user reads no tasks', $q$ select count(*)=0 from tasks $q$);
select pg_temp.denied('logged-out user cannot seed categories', $q$ select seed_default_expense_categories('11111111-1111-1111-1111-111111111111') $q$);

-- ===== Alice: migration retry and reset =====
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select pg_temp.run('first import', $q$ select rpc_migrate_local_state('{"water":{"logs":[{"amount":250}]}}', current_date) $q$);
create temp table before_retry as select count(*) c from water_logs;
select pg_temp.run('second import', $q$ select rpc_migrate_local_state('{"water":{"logs":[{"amount":250}]}}', current_date) $q$);
select pg_temp.chk('import: running twice does not duplicate', $q$ select (select count(*) from water_logs) = c from before_retry $q$);

select pg_temp.run('reset', $q$ select rpc_reset_user_data() $q$);
select pg_temp.chk('reset clears all data including split & avatar and preserves profile', $q$
  select (select count(*) from profiles)=1
  and (select books_goal_this_year=12 and avatar_path is null from profiles)
  and (select count(*) from tasks)=0
  and (select count(*) from books)=0
  and (select count(*) from habits)=0
  and (select count(*) from workout_split_days)=0
  and (select count(*) from workout_split_exercises)=0
  and (select count(*) from sleep_logs)=0
  and (select count(*) from expense_categories)=5 $q$);

do $$
declare r text; p int; f int;
begin
  select count(*) filter (where ok), count(*) filter (where not ok) into p, f from results;
  select string_agg('FAIL: '||name||coalesce(' ('||note||')',''), E'\n' order by n) into r from results where not ok;
  raise exception E'REPORT: % passed, % failed\n%', p, f, coalesce(r,'ALL GOOD');
end $$;

rollback;
