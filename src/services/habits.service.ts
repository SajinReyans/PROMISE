import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { Habit } from '../types/app';

export const habitsService = {
  async fetchAll(
    userId: string,
    todayDate: string,
  ): Promise<{ habits: Habit[]; habitHistory: Record<string, string[]> }> {
    const supabase = getSupabaseClient();

    const [habitsRes, logsRes] = await Promise.all([
      supabase.from('habits').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase
        .from('habit_logs')
        .select('habit_id, completed_date')
        .eq('user_id', userId)
        .order('completed_date', { ascending: false }),
    ]);

    if (habitsRes.error) throw normalizeSupabaseError(habitsRes.error);
    if (logsRes.error) throw normalizeSupabaseError(logsRes.error);

    const habitHistory: Record<string, string[]> = {};
    for (const row of logsRes.data ?? []) {
      if (!habitHistory[row.habit_id]) habitHistory[row.habit_id] = [];
      if (!habitHistory[row.habit_id].includes(row.completed_date)) {
        habitHistory[row.habit_id].push(row.completed_date);
      }
    }

    const habits: Habit[] = (habitsRes.data ?? []).map((h) => {
      const dates = habitHistory[h.id] ?? [];
      return {
        id: h.id,
        title: h.title,
        category: h.category,
        streak: h.current_streak,
        bestStreak: h.best_streak,
        doneToday: dates.includes(todayDate),
      };
    });

    return { habits, habitHistory };
  },

  async create(userId: string, input: { id: string; title: string; category: string }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('habits').upsert(
      {
        id: input.id,
        user_id: userId,
        title: input.title,
        category: input.category,
        current_streak: 0,
        best_streak: 0,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async update(userId: string, id: string, input: { title: string; category: string }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('habits')
      .update({
        title: input.title.trim().toUpperCase(),
        category: input.category.trim().toUpperCase(),
      })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async toggle(habitId: string, localDate: string, done: boolean, todayDate?: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_toggle_habit', {
      p_habit_id: habitId,
      p_local_date: localDate,
      p_done: done,
      ...(todayDate ? { p_today: todayDate } : {}),
    });
    if (error) throw normalizeSupabaseError(error);
  },

  async remove(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('habits').delete().eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },
};
