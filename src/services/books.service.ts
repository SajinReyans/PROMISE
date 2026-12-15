import { formatLocalDateShort, yearKey } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { Book, CurrentBook } from '../types/app';

export const booksService = {
  async fetchAll(
    userId: string,
    todayDate: string,
    goalThisYear: number,
  ): Promise<{
    currentlyReading: CurrentBook | null;
    readThisYear: number;
    goalThisYear: number;
    shelf: Book[];
  }> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('books')
      .select('*')
      .eq('user_id', userId)
      .order('shelf_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) throw normalizeSupabaseError(error);
    const rows = data ?? [];
    const currentYear = yearKey(todayDate);

    const readingRow = rows.find((b) => b.status === 'READING') ?? null;
    const currentlyReading: CurrentBook | null = readingRow
      ? {
          id: readingRow.id,
          title: readingRow.title,
          author: readingRow.author,
          currentPage: readingRow.current_page,
          totalPages: readingRow.total_pages,
          startedDate: readingRow.started_date ? formatLocalDateShort(readingRow.started_date) : formatLocalDateShort(todayDate),
        }
      : null;

    const shelf: Book[] = rows
      .filter((b) => b.status !== 'READING')
      .map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        pages: b.total_pages,
        currentPage: b.current_page,
        status: b.status,
      }));

    const readThisYear = rows.filter(
      (b) => b.status === 'COMPLETED' && b.completed_at && b.completed_at.slice(0, 4) === currentYear,
    ).length;

    return {
      currentlyReading,
      readThisYear,
      goalThisYear,
      shelf,
    };
  },

  async addToShelf(
    userId: string,
    input: { id: string; title: string; author: string; pages: number; shelfOrder: number },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('books').upsert(
      {
        id: input.id,
        user_id: userId,
        title: input.title,
        author: input.author,
        total_pages: input.pages,
        current_page: 0,
        status: 'PLANNED',
        shelf_order: input.shelfOrder,
      },
      { onConflict: 'id' },
    );
    if (error) throw normalizeSupabaseError(error);
  },

  async updatePages(userId: string, bookId: string, currentPage: number): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('books')
      .update({ current_page: currentPage })
      .eq('id', bookId)
      .eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async startBook(input: {
    bookId: string;
    title: string;
    author: string;
    totalPages: number;
    startedDate: string;
    fromExisting: boolean;
  }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_start_book', {
      p_book_id: input.bookId,
      p_title: input.title,
      p_author: input.author,
      p_total_pages: input.totalPages,
      p_started_date: input.startedDate,
      p_from_existing: input.fromExisting,
    });
    if (error) throw normalizeSupabaseError(error);
  },

  async finishBook(bookId: string, completedAt: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_finish_book', {
      p_book_id: bookId,
      p_completed_at: completedAt,
    });
    if (error) throw normalizeSupabaseError(error);
  },

  async remove(userId: string, bookId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('books').delete().eq('id', bookId).eq('user_id', userId);
    if (error) throw normalizeSupabaseError(error);
  },
};
