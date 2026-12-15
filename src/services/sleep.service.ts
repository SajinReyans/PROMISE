import { clock12, durationLabel, weekdayShortFromDate } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { SleepNight } from '../types/app';

export const sleepService = {
  async fetchRecent(userId: string): Promise<{
    lastNightDuration: string;
    sleepScore: number;
    bedTime: string;
    wakeTime: string;
    weeklyAverage: string;
    history: SleepNight[];
  }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('sleep_logs')
      .select('*')
      .eq('user_id', userId)
      .order('local_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(14);

    if (error) throw normalizeSupabaseError(error);
    const recentDesc = (data ?? []).slice(0, 7);
    const rows = recentDesc.slice().reverse();
    if (rows.length === 0) {
      return {
        lastNightDuration: '',
        sleepScore: 0,
        bedTime: '',
        wakeTime: '',
        weeklyAverage: '',
        history: [],
      };
    }

    const latest = rows[rows.length - 1];
    const avgHours = rows.reduce((sum, r) => sum + Number(r.duration_hours), 0) / rows.length;

    return {
      lastNightDuration: durationLabel(Number(latest.duration_hours)),
      sleepScore: latest.sleep_score,
      bedTime: clock12(latest.bed_minutes),
      wakeTime: clock12(latest.wake_minutes),
      weeklyAverage: durationLabel(avgHours),
      history: rows.map((r) => ({
        id: r.id,
        day: weekdayShortFromDate(r.local_date),
        hours: Number(r.duration_hours),
        date: r.local_date,
        bedMinutes: r.bed_minutes,
        wakeMinutes: r.wake_minutes,
        score: r.sleep_score,
      })),
    };
  },

  async log(
    userId: string,
    input: {
      id: string;
      localDate: string;
      bedMinutes: number;
      wakeMinutes: number;
      durationHours: number;
      sleepScore: number;
    },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('sleep_logs').upsert(
      {
        id: input.id,
        user_id: userId,
        local_date: input.localDate,
        bed_minutes: input.bedMinutes,
        wake_minutes: input.wakeMinutes,
        duration_hours: input.durationHours,
        sleep_score: input.sleepScore,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async update(
    userId: string,
    input: {
      id: string;
      localDate: string;
      bedMinutes: number;
      wakeMinutes: number;
      durationHours: number;
      sleepScore: number;
    },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('sleep_logs')
      .update({
        local_date: input.localDate,
        bed_minutes: input.bedMinutes,
        wake_minutes: input.wakeMinutes,
        duration_hours: input.durationHours,
        sleep_score: input.sleepScore,
      })
      .eq('id', input.id)
      .eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async remove(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('sleep_logs').delete().eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },
};
