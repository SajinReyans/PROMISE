import { formatIsoTime, weekKey } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { Exercise, WorkoutSet, WorkoutSplitDay, WorkoutSplitExercise } from '../types/app';
import { Json } from '../types/database';

export const SPLIT_WEEKDAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;

export function createDefaultSplit(): WorkoutSplitDay[] {
  return SPLIT_WEEKDAYS.map((_, dayOfWeek) => ({
    dayOfWeek,
    workoutName: '',
    isRestDay: false,
    exercises: [],
  }));
}

/** Counts configured training days (non-rest days with a workout name or exercises) in a weekly split. */
export function countPlannedSplitSessions(split?: WorkoutSplitDay[]): number {
  if (!split || split.length === 0) return 0;
  return split.filter(
    (d) => !d.isRestDay && (d.workoutName.trim().length > 0 || d.exercises.length > 0),
  ).length;
}

export const fitnessService = {
  async fetchAll(
    userId: string,
    todayDate: string,
  ): Promise<{
    lastWorkout: string;
    nextSession: string;
    weekSessions: number;
    weekGoal: number;
    recentExercises: Exercise[];
    sets: WorkoutSet[];
    allSets: WorkoutSet[];
    split: WorkoutSplitDay[];
  }> {
    const supabase = getSupabaseClient();
    const monday = weekKey(todayDate);

    const [planRes, exercisesRes, allSetsRes, splitDaysRes, splitExRes] = await Promise.all([
      supabase.from('fitness_plans').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('exercises').select('*').eq('user_id', userId).order('last_logged_at', { ascending: false }),
      supabase.from('workout_sets').select('*').eq('user_id', userId).order('logged_at', { ascending: false }).limit(1000),
      supabase.from('workout_split_days').select('*').eq('user_id', userId).order('day_of_week', { ascending: true }),
      supabase
        .from('workout_split_exercises')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    if (planRes.error) throw normalizeSupabaseError(planRes.error);
    if (exercisesRes.error) throw normalizeSupabaseError(exercisesRes.error);
    if (allSetsRes.error) throw normalizeSupabaseError(allSetsRes.error);
    if (splitDaysRes.error) throw normalizeSupabaseError(splitDaysRes.error);
    if (splitExRes.error) throw normalizeSupabaseError(splitExRes.error);

    const exById = new Map((exercisesRes.data ?? []).map((e) => [e.id, e]));
    const rawSets = allSetsRes.data ?? [];
    const weekSets = rawSets.filter((s) => s.local_date >= monday);
    const todaySetsRows = rawSets.filter((s) => s.local_date === todayDate);

    // Distinct training days in the Monday-anchored week
    const weekDates = new Set(weekSets.map((s) => s.local_date));

    // Count today's sets per exercise for recentExercises label
    const todayCountByEx = new Map<string, number>();
    for (const s of todaySetsRows) {
      todayCountByEx.set(s.exercise_id, (todayCountByEx.get(s.exercise_id) ?? 0) + 1);
    }

    const recentExercises: Exercise[] = (exercisesRes.data ?? []).map((e) => {
      const count = todayCountByEx.get(e.id) ?? 0;
      const topLoad = Number(e.last_top_load_kg);
      const pr = Number(e.pr_kg);
      return {
        id: e.id,
        name: e.name,
        sets: `${count} SET${count === 1 ? '' : 'S'}`,
        topWeight: `${topLoad} KG x ${e.last_top_reps} REPS`,
        pr: `${pr} KG`,
      };
    });

    const mapSet = (s: (typeof rawSets)[number]): WorkoutSet => ({
      id: s.id,
      exercise: exById.get(s.exercise_id)?.name ?? 'EXERCISE',
      loadKg: Number(s.load_kg),
      reps: s.reps,
      time: formatIsoTime(s.logged_at),
      date: s.local_date,
      loggedAt: s.logged_at,
    });

    const allSets: WorkoutSet[] = rawSets.map(mapSet);
    const sets: WorkoutSet[] = todaySetsRows.map(mapSet);

    const dayRowByDow = new Map((splitDaysRes.data ?? []).map((d) => [d.day_of_week, d]));
    const exByDayId = new Map<string, WorkoutSplitExercise[]>();
    for (const row of splitExRes.data ?? []) {
      const list = exByDayId.get(row.split_day_id) ?? [];
      list.push({
        id: row.id,
        exerciseName: row.exercise_name,
        targetSets: row.target_sets,
        targetReps: row.target_reps,
        sortOrder: row.sort_order,
      });
      exByDayId.set(row.split_day_id, list);
    }

    const split: WorkoutSplitDay[] = SPLIT_WEEKDAYS.map((_, dow) => {
      const row = dayRowByDow.get(dow);
      if (!row) {
        return { dayOfWeek: dow, workoutName: '', isRestDay: false, exercises: [] };
      }
      return {
        id: row.id,
        dayOfWeek: dow,
        workoutName: row.workout_name,
        isRestDay: row.is_rest_day,
        exercises: exByDayId.get(row.id) ?? [],
      };
    });

    return {
      lastWorkout: planRes.data?.last_workout ?? '',
      nextSession: planRes.data?.next_session ?? '',
      weekSessions: weekDates.size,
      weekGoal: countPlannedSplitSessions(split),
      recentExercises,
      sets,
      allSets,
      split,
    };
  },

  async logSet(input: {
    id: string;
    exerciseName: string;
    loadKg: number;
    reps: number;
    localDate: string;
    loggedAt: string;
  }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_log_workout_set', {
      p_set_id: input.id,
      p_exercise_name: input.exerciseName,
      p_load_kg: input.loadKg,
      p_reps: input.reps,
      p_local_date: input.localDate,
      p_logged_at: input.loggedAt,
    });
    if (error) throw normalizeSupabaseError(error);
  },

  async updateSet(setId: string, loadKg: number, reps: number): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_update_workout_set', {
      p_set_id: setId,
      p_load_kg: loadKg,
      p_reps: reps,
    });
    if (error) throw normalizeSupabaseError(error);
  },

  async deleteSet(setId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_delete_workout_set', { p_set_id: setId });
    if (error) throw normalizeSupabaseError(error);
  },

  async setNextSession(userId: string, nextSession: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('fitness_plans')
      .upsert({ user_id: userId, next_session: nextSession }, { onConflict: 'user_id' });
    if (error) throw normalizeSupabaseError(error);
  },

  async saveSplit(days: WorkoutSplitDay[]): Promise<void> {
    const supabase = getSupabaseClient();
    const payload = days.map((d) => ({
      dayOfWeek: d.dayOfWeek,
      workoutName: d.workoutName,
      isRestDay: d.isRestDay,
      exercises: d.exercises.map((ex, idx) => ({
        id: ex.id,
        exerciseName: ex.exerciseName,
        targetSets: ex.targetSets,
        targetReps: ex.targetReps,
        sortOrder: idx,
      })),
    }));
    const { error } = await supabase.rpc('rpc_save_workout_split', {
      p_days: payload as unknown as Json,
    });
    if (error) throw normalizeSupabaseError(error);
  },
};
