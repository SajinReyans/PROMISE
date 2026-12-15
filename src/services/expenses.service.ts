import { formatIsoShortDateTime, yearMonthKey } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { ExpenseCategory, Transaction } from '../types/app';

export const expensesService = {
  async fetchAll(
    userId: string,
    todayDate: string,
  ): Promise<{
    monthBudget: number;
    monthSpent: number;
    todaySpent: number;
    categories: ExpenseCategory[];
    transactions: Transaction[];
  }> {
    const supabase = getSupabaseClient();
    const ym = yearMonthKey(todayDate);

    const [budgetRes, catsRes, txRes] = await Promise.all([
      supabase.from('expense_budgets').select('*').eq('user_id', userId).eq('year_month', ym).maybeSingle(),
      supabase.from('expense_categories').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
      supabase.from('expense_transactions').select('*').eq('user_id', userId).order('occurred_at', { ascending: false }),
    ]);

    if (budgetRes.error) throw normalizeSupabaseError(budgetRes.error);
    if (catsRes.error) throw normalizeSupabaseError(catsRes.error);
    if (txRes.error) throw normalizeSupabaseError(txRes.error);

    const catRows = catsRes.data ?? [];
    const txRows = txRes.data ?? [];
    const catNameById = new Map(catRows.map((c) => [c.id, c.name]));
    const catSpentById = new Map<string, number>();

    let monthSpent = 0;
    let todaySpent = 0;

    for (const tx of txRows) {
      const amt = Number(tx.amount);
      if (tx.local_date.startsWith(ym)) {
        monthSpent += amt;
        catSpentById.set(tx.category_id, (catSpentById.get(tx.category_id) ?? 0) + amt);
      }
      if (tx.local_date === todayDate) {
        todaySpent += amt;
      }
    }

    const categories: ExpenseCategory[] = catRows.map((c) => ({
      id: c.id,
      name: c.name,
      spent: catSpentById.get(c.id) ?? 0,
      budget: Number(c.budget),
    }));

    const transactions: Transaction[] = txRows.map((tx) => ({
      id: tx.id,
      desc: tx.description,
      amount: Number(tx.amount),
      category: catNameById.get(tx.category_id) ?? 'OTHER',
      time: formatIsoShortDateTime(tx.occurred_at),
    }));

    return {
      monthBudget: Number(budgetRes.data?.month_budget ?? 0),
      monthSpent,
      todaySpent,
      categories,
      transactions,
    };
  },

  async addTransaction(
    userId: string,
    input: { id: string; amount: number; desc: string; categoryName: string; localDate: string; occurredAt: string },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const { data: catRow, error: catErr } = await supabase
      .from('expense_categories')
      .select('id')
      .eq('user_id', userId)
      .eq('name', input.categoryName)
      .maybeSingle();

    if (catErr) throw normalizeSupabaseError(catErr);

    let categoryId = catRow?.id;
    if (!categoryId) {
      const { data: insertedCat, error: insertCatErr } = await supabase
        .from('expense_categories')
        .upsert({ user_id: userId, name: input.categoryName, budget: 0, sort_order: 99 }, { onConflict: 'user_id,name' })
        .select('id')
        .single();
      if (insertCatErr) throw normalizeSupabaseError(insertCatErr);
      categoryId = insertedCat.id;
    }

    const { error } = await supabase.from('expense_transactions').upsert(
      {
        id: input.id,
        user_id: userId,
        category_id: categoryId,
        description: input.desc,
        amount: input.amount,
        local_date: input.localDate,
        occurred_at: input.occurredAt,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async removeTransaction(userId: string, id: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('expense_transactions').delete().eq('id', id).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async setMonthBudget(userId: string, yearMonth: string, amount: number): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('expense_budgets')
      .upsert({ user_id: userId, year_month: yearMonth, month_budget: amount }, { onConflict: 'user_id,year_month' });
    if (error) throw normalizeSupabaseError(error);
  },

  async setCategoryBudget(userId: string, categoryName: string, budget: number): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('expense_categories')
      .update({ budget })
      .eq('user_id', userId)
      .eq('name', categoryName);
    if (error) throw normalizeSupabaseError(error);
  },
};
