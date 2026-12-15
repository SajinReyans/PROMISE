export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type BookStatus = 'PLANNED' | 'READING' | 'COMPLETED';

export type ActiveModulesJson = {
  tasks: boolean;
  habits: boolean;
  fitness: boolean;
  expenses: boolean;
  books: boolean;
  water: boolean;
  sleep: boolean;
};

export type ProfileRow = {
  id: string;
  name: string;
  timezone: string;
  currency: string;
  water_goal_ml: number;
  sleep_goal_hours: number;
  books_goal_this_year: number;
  reduced_motion: boolean;
  avatar_path: string | null;
  local_migrated_at: string | null;
  active_modules: ActiveModulesJson;
  last_active_date: string | null;
  created_at: string;
  updated_at: string;
};

export type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  category: string;
  priority: PriorityLevel;
  due_time: string;
  completed: boolean;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
};

export type HabitRow = {
  id: string;
  user_id: string;
  title: string;
  category: string;
  current_streak: number;
  best_streak: number;
  created_at: string;
};

export type HabitLogRow = {
  id: string;
  habit_id: string;
  user_id: string;
  completed_date: string;
  created_at: string;
};

export type WaterLogRow = {
  id: string;
  user_id: string;
  amount_ml: number;
  local_date: string;
  logged_at: string;
};

export type FitnessPlanRow = {
  user_id: string;
  next_session: string;
  last_workout: string;
  week_goal: number;
  updated_at: string;
};

export type ExerciseRow = {
  id: string;
  user_id: string;
  name: string;
  pr_kg: number;
  last_top_load_kg: number;
  last_top_reps: number;
  last_logged_at: string;
};

export type WorkoutSetRow = {
  id: string;
  user_id: string;
  exercise_id: string;
  load_kg: number;
  reps: number;
  local_date: string;
  logged_at: string;
};

export type WorkoutSplitDayRow = {
  id: string;
  user_id: string;
  day_of_week: number;
  workout_name: string;
  is_rest_day: boolean;
  updated_at: string;
};

export type WorkoutSplitExerciseRow = {
  id: string;
  split_day_id: string;
  user_id: string;
  exercise_name: string;
  target_sets: number;
  target_reps: number;
  sort_order: number;
  created_at: string;
};

export type ExpenseBudgetRow = {
  id: string;
  user_id: string;
  year_month: string;
  month_budget: number;
};

export type ExpenseCategoryRow = {
  id: string;
  user_id: string;
  name: string;
  budget: number;
  sort_order: number;
};

export type ExpenseTransactionRow = {
  id: string;
  user_id: string;
  category_id: string;
  description: string;
  amount: number;
  local_date: string;
  occurred_at: string;
};

export type BookRow = {
  id: string;
  user_id: string;
  title: string;
  author: string;
  total_pages: number;
  current_page: number;
  status: BookStatus;
  started_date: string | null;
  completed_at: string | null;
  shelf_order: number;
  created_at: string;
};

export type SleepLogRow = {
  id: string;
  user_id: string;
  local_date: string;
  bed_minutes: number;
  wake_minutes: number;
  duration_hours: number;
  sleep_score: number;
  created_at: string;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12';
  };
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          name?: string;
          timezone?: string;
          currency?: string;
          water_goal_ml?: number;
          sleep_goal_hours?: number;
          books_goal_this_year?: number;
          reduced_motion?: boolean;
          avatar_path?: string | null;
          local_migrated_at?: string | null;
          active_modules?: ActiveModulesJson;
          last_active_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          timezone?: string;
          currency?: string;
          water_goal_ml?: number;
          sleep_goal_hours?: number;
          books_goal_this_year?: number;
          reduced_motion?: boolean;
          avatar_path?: string | null;
          local_migrated_at?: string | null;
          active_modules?: ActiveModulesJson;
          last_active_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: TaskRow;
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          category: string;
          priority: PriorityLevel;
          due_time?: string;
          completed?: boolean;
          completed_at?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          category?: string;
          priority?: PriorityLevel;
          due_time?: string;
          completed?: boolean;
          completed_at?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      habits: {
        Row: HabitRow;
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          category: string;
          current_streak?: number;
          best_streak?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          category?: string;
          current_streak?: number;
          best_streak?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: HabitLogRow;
        Insert: {
          id?: string;
          habit_id: string;
          user_id: string;
          completed_date: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          habit_id?: string;
          user_id?: string;
          completed_date?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'habit_logs_habit_owner_fk';
            columns: ['habit_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'habits';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      water_logs: {
        Row: WaterLogRow;
        Insert: {
          id?: string;
          user_id: string;
          amount_ml: number;
          local_date: string;
          logged_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          amount_ml?: number;
          local_date?: string;
          logged_at?: string;
        };
        Relationships: [];
      };
      fitness_plans: {
        Row: FitnessPlanRow;
        Insert: {
          user_id: string;
          next_session?: string;
          last_workout?: string;
          week_goal?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          next_session?: string;
          last_workout?: string;
          week_goal?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      exercises: {
        Row: ExerciseRow;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          pr_kg?: number;
          last_top_load_kg?: number;
          last_top_reps?: number;
          last_logged_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          pr_kg?: number;
          last_top_load_kg?: number;
          last_top_reps?: number;
          last_logged_at?: string;
        };
        Relationships: [];
      };
      workout_sets: {
        Row: WorkoutSetRow;
        Insert: {
          id?: string;
          user_id: string;
          exercise_id: string;
          load_kg: number;
          reps: number;
          local_date: string;
          logged_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          exercise_id?: string;
          load_kg?: number;
          reps?: number;
          local_date?: string;
          logged_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_sets_exercise_owner_fk';
            columns: ['exercise_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      workout_split_days: {
        Row: WorkoutSplitDayRow;
        Insert: {
          id?: string;
          user_id: string;
          day_of_week: number;
          workout_name?: string;
          is_rest_day?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          day_of_week?: number;
          workout_name?: string;
          is_rest_day?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      workout_split_exercises: {
        Row: WorkoutSplitExerciseRow;
        Insert: {
          id?: string;
          split_day_id: string;
          user_id: string;
          exercise_name: string;
          target_sets?: number;
          target_reps?: number;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          split_day_id?: string;
          user_id?: string;
          exercise_name?: string;
          target_sets?: number;
          target_reps?: number;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_split_exercises_day_owner_fk';
            columns: ['split_day_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'workout_split_days';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      expense_budgets: {
        Row: ExpenseBudgetRow;
        Insert: {
          id?: string;
          user_id: string;
          year_month: string;
          month_budget?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          year_month?: string;
          month_budget?: number;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: ExpenseCategoryRow;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          budget?: number;
          sort_order?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          budget?: number;
          sort_order?: number;
        };
        Relationships: [];
      };
      expense_transactions: {
        Row: ExpenseTransactionRow;
        Insert: {
          id?: string;
          user_id: string;
          category_id: string;
          description: string;
          amount: number;
          local_date: string;
          occurred_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category_id?: string;
          description?: string;
          amount?: number;
          local_date?: string;
          occurred_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_transactions_category_owner_fk';
            columns: ['category_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'expense_categories';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      books: {
        Row: BookRow;
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          author: string;
          total_pages: number;
          current_page?: number;
          status: BookStatus;
          started_date?: string | null;
          completed_at?: string | null;
          shelf_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          author?: string;
          total_pages?: number;
          current_page?: number;
          status?: BookStatus;
          started_date?: string | null;
          completed_at?: string | null;
          shelf_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      sleep_logs: {
        Row: SleepLogRow;
        Insert: {
          id?: string;
          user_id: string;
          local_date: string;
          bed_minutes: number;
          wake_minutes: number;
          duration_hours: number;
          sleep_score: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          local_date?: string;
          bed_minutes?: number;
          wake_minutes?: number;
          duration_hours?: number;
          sleep_score?: number;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      rpc_toggle_habit: {
        Args: { p_habit_id: string; p_local_date: string; p_done: boolean; p_today?: string };
        Returns: {
          habit_id: string;
          current_streak: number;
          best_streak: number;
          done_today: boolean;
        }[];
      };
      rpc_log_workout_set: {
        Args: {
          p_set_id: string | null;
          p_exercise_name: string;
          p_load_kg: number;
          p_reps: number;
          p_local_date: string;
          p_logged_at?: string;
        };
        Returns: {
          set_id: string;
          exercise_id: string;
          exercise_name: string;
          pr_kg: number;
        }[];
      };
      rpc_update_workout_set: {
        Args: { p_set_id: string; p_load_kg: number; p_reps: number };
        Returns: undefined;
      };
      rpc_delete_workout_set: {
        Args: { p_set_id: string };
        Returns: undefined;
      };
      rpc_save_workout_split: {
        Args: { p_days: Json };
        Returns: undefined;
      };
      rpc_start_book: {
        Args: {
          p_book_id: string | null;
          p_title: string;
          p_author: string;
          p_total_pages: number;
          p_started_date: string;
          p_from_existing?: boolean;
        };
        Returns: string;
      };
      rpc_finish_book: {
        Args: { p_book_id: string; p_completed_at?: string };
        Returns: undefined;
      };
      rpc_reset_user_data: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      rpc_migrate_local_state: {
        Args: { p_payload: Json; p_local_date: string };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
