import { formatIsoTime } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { WaterLog } from '../types/app';

export const waterService = {
  async fetchToday(userId: string, todayDate: string): Promise<{ currentMl: number; logs: WaterLog[] }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('water_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('local_date', todayDate)
      .order('logged_at', { ascending: false });

    if (error) throw normalizeSupabaseError(error);
    const rows = data ?? [];
    const currentMl = rows.reduce((sum, r) => sum + r.amount_ml, 0);
    const logs: WaterLog[] = rows.map((r) => ({
      id: r.id,
      time: formatIsoTime(r.logged_at),
      amount: r.amount_ml,
    }));
    return { currentMl, logs };
  },

  async log(userId: string, input: { id: string; amountMl: number; localDate: string; loggedAt: string }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('water_logs').upsert(
      {
        id: input.id,
        user_id: userId,
        amount_ml: input.amountMl,
        local_date: input.localDate,
        logged_at: input.loggedAt,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async remove(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('water_logs').delete().eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },
};
