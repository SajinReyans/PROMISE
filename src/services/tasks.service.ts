import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { Priority, Task } from '../types/app';
import { Database, TaskRow } from '../types/database';

function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    priority: row.priority,
    dueTime: row.due_time,
    completed: row.completed,
  };
}

export const tasksService = {
  async fetchAll(userId: string): Promise<Task[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) throw normalizeSupabaseError(error);
    return (data ?? []).map(mapTask);
  },

  async create(
    userId: string,
    input: { id: string; title: string; category: string; priority: Priority; dueTime: string; sortOrder: number },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('tasks').upsert(
      {
        id: input.id,
        user_id: userId,
        title: input.title,
        category: input.category,
        priority: input.priority,
        due_time: input.dueTime,
        completed: false,
        completed_at: null,
        sort_order: input.sortOrder,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async toggle(userId: string, id: string, completed: boolean): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('tasks')
      .update({
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async update(
    userId: string,
    id: string,
    patch: Partial<{ title: string; category: string; priority: Priority; dueTime: string }>,
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const updateRow: Database['public']['Tables']['tasks']['Update'] = {};
    if (patch.title !== undefined) updateRow.title = patch.title.trim().toUpperCase();
    if (patch.category !== undefined) updateRow.category = patch.category.trim().toUpperCase();
    if (patch.priority !== undefined) updateRow.priority = patch.priority;
    if (patch.dueTime !== undefined) updateRow.due_time = patch.dueTime.trim().toUpperCase() || 'TODAY';

    const { error } = await supabase.from('tasks').update(updateRow).eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async remove(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('tasks').delete().eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },
};
