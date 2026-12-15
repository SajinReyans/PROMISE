# PROMISE — Technical Architecture & System Specification

PROMISE is an offline-first personal life-tracking application ("quiet personal operating system") built with **Expo**, **React Native**, and **TypeScript**, targeting **iOS**, **Android**, and **Web**. It tracks seven personal modules: **Tasks**, **Habits**, **Fitness**, **Expenses**, **Books**, **Water**, and **Sleep**.

> [!IMPORTANT]
> **Architecture & Deployment Status**
> - **Implemented in repository:** Complete Expo + React Native TypeScript app integrated with **Supabase Auth**, **Supabase PostgreSQL** (15 tables + private `profile-avatars` Storage bucket + RLS policies + triggers + transactional RPCs in `supabase/migrations/`), chunked **Expo SecureStore** session persistence, offline-first `AsyncStorage` + queued cloud sync (`src/services/sync.service.ts`), first-time `promise_state_v2` local-to-cloud migration (`src/services/migration.service.ts`), and full Phase 2 enhancements (centered auth form, Water `+100 ml`, Habit editing/deletion/historical dates, Sleep alarm-style `TimePicker` & historical editing, Profile annual reading goal + gallery avatar upload + password-verified reset, and Fitness custom 7-day workout split builder + stepper set logger + real analytics charts).
> - **Supabase migration note:** Ensure all SQL migrations in `supabase/migrations/` (through `20261214000001_phase2_features.sql`) are executed in your Supabase project SQL Editor (see [Section 11](#11-supabase-setup-build-run--verification)).

---

## Table of Contents

1. [Application Purpose, Features & Complete User Workflows](#1-application-purpose-features--complete-user-workflows)
2. [Frontend Architecture](#2-frontend-architecture)
3. [Backend Architecture & Client-Side Business Logic](#3-backend-architecture--client-side-business-logic)
4. [Existing Data Models, Entities & Relationships](#4-existing-data-models-entities--relationships)
5. [Data Read, Write, Update & Delete (CRUD) Inventory](#5-data-read-write-update--delete-crud-inventory)
6. [User Roles, Permissions & Authentication](#6-user-roles-permissions--authentication)
7. [Environment Variables, External Services & Integrations](#7-environment-variables-external-services--integrations)
8. [Project Folder Structure & Important Files](#8-project-folder-structure--important-files)
9. [Database Architecture (Implemented Migrations)](#9-database-requirements-proposed)
10. [Remaining Limitations & Pre-Production Notes](#10-missing-implementations-discrepancies--pre-production-checklist)
11. [Supabase Setup, Build, Run & Verification](#11-supabase-setup-build-run--verification)

---

## 1. Application Purpose, Features & Complete User Workflows

### 1.1 Purpose & Core Philosophy
PROMISE provides a single-user, distraction-free personal dashboard with a locked dark, square-cornered, typographic design system (`DESIGN.md`, `src/theme.ts`, `docs/reference.html`). All numbers displayed across the UI are computed directly from the in-memory `AppState` persisted on-device.

### 1.2 Features by Module

| Module (`ModuleKey`) | Primary Capabilities |
|---|---|
| `tasks` | Create tasks (title, category, priority, due time), filter (`ALL`/`OPEN`/`DONE`), toggle completion with animated strikethrough, delete with Undo. |
| `habits` | Create daily habits (title, category), daily check-in toggle, streak & best streak tracking, 30-day stepped consistency strip, long-press delete with confirmation & Undo. |
| `fitness` | Plan upcoming workout session title, log individual sets (exercise, load in kg, reps), auto-increment weekly session count on first set of the day, track per-exercise all-time PRs & today's sets. |
| `expenses` | Set/edit monthly discretionary budget, log expenses against 5 default categories, view monthly/today spend totals, remaining/over-budget alerts, and recent transactions. |
| `books` | Track an active book (`currentlyReading`) with `-10`/`-1`/`+1`/`+10` page steppers, finish book to increment yearly count, manage a shelf of `PLANNED`/`COMPLETED` books, swap books onto desk. |
| `water` | Track daily hydration (`currentMl` vs `goalMl`) via animated fill vessel, quick-log `+250`/`+500`/`+750` ml, inspect today's timestamped hydration logs. |
| `sleep` | Log bedtime and wake time (12h or 24h strings), compute overnight duration and goal-based score (`0–100%`), render 7-night SVG bar chart vs goal line, view derived sleep observations. |

### 1.3 Complete User Workflows

#### A. App Boot, Hydration & Day/Week/Month/Year Rollover
1. `RootLayout` (`app/_layout.tsx`) loads `assets/fonts/BebasNeue-Regular.ttf` via `useFonts` and calls `hydrate()` (`src/store.ts`).
2. While `!fontsLoaded || !ui.hydrated`, a dark loading overlay displaying a bordered rose `P` renders over the mounted `<Stack />` (preserving initial URLs in `expo-router`).
3. `hydrate()` reads `promise_state_v2` from `AsyncStorage`, shallow-merges it over a deep clone of `initialData`, and invokes `applyRollover()`.
4. `RootLayout` subscribes to React Native `AppState` `'change'` events; whenever the app returns to `'active'`, it calls `actions.rollover()` (`applyRollover()`).
5. `rollover(s, today)` compares `s.lastActiveDate` (`YYYY-MM-DD`) with local `today`:
   - If `lastActiveDate === today`, nothing resets.
   - If `lastActiveDate` is non-empty and differs from `today`:
     - **Daily reset:** `water.currentMl = 0`, `water.logs = []`, `expenses.todaySpent = 0`, `fitness.sets = []`. For every habit: if `!(h.doneToday && last === yesterday)`, `h.streak = 0`; then `h.doneToday = false`.
     - **Monthly reset (`YYYY-MM` changed):** `expenses.monthSpent = 0`, all `expenses.categories[].spent = 0`.
     - **Weekly reset (Monday-anchored `weekKey` changed):** `fitness.weekSessions = 0`.
     - **Yearly reset (`YYYY` changed):** `books.readThisYear = 0`.
   - Sets `s.lastActiveDate = today` and persists.

#### B. Global Quick Log & Toast/Undo Flow
1. Every screen uses `<Screen>`, which renders `+ QUICK LOG` in the top-right header (`actions.openQuickLog('menu')`).
2. `QuickLog` (`src/components/QuickLog.tsx`) opens a bottom `Sheet` modal in one of four modes (`QuickLogMode`: `'menu' | 'task' | 'expense' | 'set'`):
   - `'menu'` ("INSTANT ENTRY"): 5 tiles — `+ NEW TASK`, `+ EXPENSE`, `WATER +250ML` (immediate log + close), `WATER +500ML` (immediate log + close), `LOG SET`.
   - `'task'` ("NEW TASK"): Title, Category (`FOCUS`, `FITNESS`, `FINANCE`, `HEALTH`), Priority (`HIGH`, `MEDIUM`, `LOW`), Due Time (optional, defaults to `'TODAY'`).
   - `'expense'` ("NEW EXPENSE"): Amount (`> 0`), Description, Category (from `s.expenses.categories`).
   - `'set'` ("LOG SET"): Recent exercise quick-select chips, Exercise name, Load (kg `>= 0`), Reps (`> 0`). Displays `LAST TOP SET` hint if exercise matches an entry in `recentExercises`.
3. Forms mount only while `ui.quickLogOpen` is `true`, resetting local inputs on every open. Navigating into a form from `'menu'` shows `< BACK`; direct opens (e.g., `+ NEW TASK` on Tasks screen) show only `CANCEL`.
4. All store mutations go through `commit(mutate, message?, undoable = true)` in `src/store.ts`:
   - Captures `prev = state`, deep-clones `state`, runs `mutate(next)`, replaces `state`, calls `persist()` (fire-and-forget `AsyncStorage.setItem`), and notifies `useSyncExternalStore` subscribers.
   - If `message` is provided, sets `ui.toast` rendered by `ToastHost` (`src/components/ToastHost.tsx`), auto-dismissed after **4,000 ms**.
   - If `undoable` is `true`, tapping `UNDO` restores `state = prev`, persists, and clears the toast. (Note: `UNDO` clears `toast` via `setUI({ toast: null })` and persists `prev`, relying on the toast state change to trigger `emit()`.)

#### C. Screen-by-Screen User Flows
1. **Home (`app/(tabs)/index.tsx`)**:
   - Displays hero card with `completionRate(s)` percentage (`(tasksDone + habitsDone) / (tasks.length + habits.length)`), `Ring`, status sentence, onboarding `+ TASK` / `+ HABIT` buttons if `tasks.length + habits.length === 0`, and summary segments (`TASKS`, `HABITS`, `WATER`, `SLEEP` filtered by `activeModules`).
   - Renders up to 3 tasks (inline toggle via `Checkbox`) and up to 4 habits (inline check-in), plus paired summary cards (`Water` with `+250`/`+500`/`LOG`, `Fitness`, `Expenses`, `Books`) and a `LIFE MODULES` navigation list for all enabled stack modules.
2. **Tasks (`app/(tabs)/tasks.tsx`)**:
   - Shows open/done counts, `+ NEW TASK` button (`openQuickLog('task')`), and segmented filter (`ALL`, `OPEN`, `DONE` with counts).
   - Lists tasks sorted open-first (preserving store order within each group). Tapping checkbox toggles completion with animated 300ms strikethrough (`StrikeTitle`, instant if reduced motion). Tapping trash icon deletes immediately with an undoable toast.
3. **Habits (`app/(tabs)/habits.tsx`)**:
   - Displays `ConsistencyStrip` (30 vertical bars representing the last 30 days, stepped into 4 opacity quartiles based on current `streak` and `doneToday`) and habit cards.
   - Tapping `+ NEW HABIT` opens a local `Sheet` with Title and Category (`HEALTH`, `FITNESS`, `RECOVERY`, `DISCIPLINE`, `FOCUS`).
   - Tapping checkbox toggles `doneToday` (increments/decrements `streak` and updates `bestStreak`). Long-pressing a habit card (or triggering the `longpress` accessibility action) opens an `Alert.alert` confirmation to remove the habit.
4. **Insights (`app/(tabs)/insights.tsx`)**:
   - Read-only synthesis screen. Renders KPI tiles (`COMPLETION RATE`, `TASKS DONE / OPEN`, `WATER OF GOAL`, `MONTH BUDGET USED` / `SPENT THIS MONTH`) and tappable `Observation` cards (habit streak leader, hydration remaining, budget status, sleep average vs goal, current book progress, weekly fitness sessions, task progress) gated by `user.activeModules`.
5. **Profile (`app/(tabs)/profile.tsx`)**:
   - Displays avatar monogram/icon, user name (or `ADD YOUR NAME`), optional `email`, `timezone`, and `currency`. Edit icon opens a `Sheet` to update `user.name`.
   - Preferences: `REDUCED MOTION` switch, `DAILY WATER GOAL` stepper (`+/- 250 ml`, min `1000 ml`), `SLEEP GOAL` stepper (`+/- 0.5 hrs`, `5.0–10.0 hrs`).
   - `ACTIVE MODULES`: 7 switches toggling `user.activeModules[key]`.
   - `DATA`: `EXPORT DATA` invokes native `Share.share` with pretty-printed JSON of `state`; `RESET ALL DATA` prompts `Alert.alert` and resets `state` to `initialData`.
6. **Fitness (`app/fitness.tsx`)**:
   - Upcoming session card (`PLAN` / `EDIT` opens local `Sheet` calling `actions.setNextSession`), weekly session progress bar (`weekSessions / weekGoal`), last workout, and `LOG SET` (`openQuickLog('set')`).
   - Lists `recentExercises` (showing last top set, sets count, and all-time PR) and `sets` logged today.
7. **Expenses (`app/expenses.tsx`)**:
   - Monthly budget card (`monthSpent` vs `monthBudget`, `todaySpent`, progress bar turning `statusAmber` above `85%`, `SET BUDGET` / `EDIT BUDGET` local `Sheet`).
   - Category stratification cards for `expenses.categories` and chronological list of `expenses.transactions` (newest first).
8. **Books (`app/books.tsx`)**:
   - Active book card (`currentlyReading`) with cover placeholder, page progress bar, `-10`/`-1`/`+1`/`+10` steppers (`updateBookPages`), and `FINISH BOOK` (`finishBook`).
   - Yearly reading goal card (`readThisYear / goalThisYear`).
   - Library shelf list: `PLANNED` books have a `START` button (`startFromShelf(i)` moves any active book back to shelf as `PLANNED` and starts the selected book at page 0); `COMPLETED` books show status text. `+ ADD BOOK` / `START A BOOK` opens local `Sheet`.
9. **Water (`app/water.tsx`)**:
   - Animated SVG liquid fill card (`Reanimated` 600ms fill height transition, static if reduced motion), `+250 ML`, `+500 ML`, `+750 ML` tap buttons, and today's log entries.
10. **Sleep (`app/sleep.tsx`)**:
    - `LOG SLEEP` button opens local `Sheet` accepting bedtime & wake time validated by `parseClock()`.
    - Displays last night summary card with `Ring` (`sleepScore`), 7-night SVG bar chart with dashed goal line (`hours >= goal` in `rose`, under-goal in `muted`), and 4 observations (`BEST NIGHT`, `SHORTEST NIGHT`, `NIGHTS UNDER GOAL`, `AVERAGE VS GOAL`).

---

## 2. Frontend Architecture

### 2.1 Tech Stack & Libraries (`package.json`)

| Dependency | Version | Role |
|---|---|---|
| `expo` | `~58.1.2` | Managed Expo runtime & build tooling |
| `expo-router` | `~58.0.35` | File-based navigation (`expo-router/entry`), Stack + Tabs |
| `react` / `react-dom` | `19.3.0` | React runtime (`useSyncExternalStore` for store subscription) |
| `react-native` | `0.88.2` | Core native UI primitives, `AppState`, `Share`, `Alert`, `AccessibilityInfo` |
| `react-native-web` | `^0.21.4` | Web target rendering via Metro bundler |
| `react-native-reanimated` | `4.7.1` | Background contour animations (`AmbientField`), `StrikeTitle`, `WaterScreen` fill |
| `react-native-worklets` | `0.13.0` | Worklet runtime required by Reanimated 4 |
| `react-native-svg` | `15.16.0` | `Ring`, `AmbientField` paths, `WaterScreen` gradient, `SleepScreen` bar chart |
| `@react-native-async-storage/async-storage` | `2.2.0` | Local key-value persistence (`promise_state_v2`) |
| `@expo/vector-icons` | `^15.0.2` | `Ionicons` icon set |
| `expo-font` | `~58.0.12` | Loads `BebasNeue-Regular.ttf` as `BebasNeue` |
| `expo-constants` | `~58.0.16` | Expo runtime constants dependency |
| `expo-linking` | `~58.0.17` | Deep linking scheme (`promise://`) |
| `expo-status-bar` | `~58.0.6` | Light status bar styling |
| `react-native-safe-area-context` | `~5.11.1` | Safe area insets for `Screen` and `Sheet` |
| `react-native-gesture-handler` | `~3.3.0` | Gesture support required by Expo Router / Reanimated |
| `react-native-screens` | `~4.31.0` | Native navigation container screens |
| `typescript` | `~6.0.3` | Strict type checking (`strict: true`) |

### 2.2 Navigation & Routes (`app/`)

`app/_layout.tsx` mounts an `expo-router` `<Stack screenOptions={{ headerShown: false }}>` at the root, wrapping:

| Route | File | Navigator | Title |
|---|---|---|---|
| `/` (index) | `app/(tabs)/index.tsx` | Bottom Tab (`HOME`) | `TODAY'S PROMISE` |
| `/tasks` | `app/(tabs)/tasks.tsx` | Bottom Tab (`TASKS`) | `TASK REGISTER` |
| `/habits` | `app/(tabs)/habits.tsx` | Bottom Tab (`HABITS`) | `HABIT CONSISTENCY` |
| `/insights` | `app/(tabs)/insights.tsx` | Bottom Tab (`INSIGHTS`) | `SYNTHESIS & INSIGHTS` |
| `/profile` | `app/(tabs)/profile.tsx` | Bottom Tab (`PROFILE`) | `PROFILE & PREFERENCES` |
| `/fitness` | `app/fitness.tsx` | Root Stack (back button) | `STRENGTH & RECOVERY` |
| `/expenses` | `app/expenses.tsx` | Root Stack (back button) | `EXPENSE RECONCILIATION` |
| `/books` | `app/books.tsx` | Root Stack (back button) | `PERSONAL LIBRARY` |
| `/water` | `app/water.tsx` | Root Stack (back button) | `HYDRATION LOG` |
| `/sleep` | `app/sleep.tsx` | Root Stack (back button) | `SLEEP & CIRCADIAN` |

### 2.3 Design Tokens & Shared Components

- **Design Tokens (`src/theme.ts`, `DESIGN.md`)**:
  - Colors: `void` (`#09090D`), `charcoal` (`#17151D`), `plum` (`#281322`), `rose` (`#E83E85`), `magenta` (`#B81760`), `silver` (`#E8E5EC`), `muted` (`#96909F`), `aura` (`#FF75B5`), `statusGreen` (`#5A7365`), `statusAmber` (`#9E7448`), `hairline` (`rgba(232, 229, 236, 0.09)`), `pressed`, `overlay`.
  - Typography: Single font `BebasNeue` with `tabular-nums`, variants `micro` (12), `caption` (14), `body` (17), `bodyLg` (20), `title` (24), `h1` (36), `hero` (60).
  - Geometry: `radius = 0` everywhere (except 6px round status dot in `ToastHost`), minimum touch target `hit = 44`, spacing scale `4/8/12/16/20/24/32`.
- **Shared UI Components (`src/components/ui.tsx`)**:
  - `T`: Enforces `BebasNeue`, `tabular-nums`, and type variants.
  - `Screen`: Safe-area `ScrollView` with `AmbientField`, optional `back` chevron, `todayLabel()`, `+ QUICK LOG` button, and `h1` title.
  - `Card`, `SectionHeader`, `Button` (`primary` | `secondary` | `ghost`), `ProgressBar`, `Ring` (SVG circular progress), `Checkbox`, `Divider`, `Stat`, `Segmented` (horizontal chip selector), `Field`, `Sheet` (bottom `Modal` with `KeyboardAvoidingView`), `EmptyState`.
- **Global Overlay Components**:
  - `AmbientField` (`src/components/AmbientField.tsx`): Renders 7 animated SVG sine/cosine contour lines (`CYCLE_MS = 100_000`) whose vertical amplitude scales with `0.8 + completionRate(s) * 0.5`. Stops animation when `user.reducedMotion` or OS `AccessibilityInfo.isReduceMotionEnabled()` is true.
  - `QuickLog` (`src/components/QuickLog.tsx`): Global modal sheet controlled by `ui.quickLogOpen` / `ui.quickLogMode`.
  - `ToastHost` (`src/components/ToastHost.tsx`): Floating toast bar at `bottom: 104` with 4s auto-dismiss and optional `UNDO` trigger.

### 2.4 State Management (`src/store.ts`)
- Custom lightweight external store backed by React 19's `useSyncExternalStore`.
- Exposes `useStore(): AppState` and `useUI(): UIState`.
- Mutations occur exclusively via `actions.*` which wrap synchronous state updates in `commit(mutate, message?, undoable?)` and persist the entire serialized `AppState` JSON blob to `AsyncStorage` under key `promise_state_v2`.

---

## 3. Backend Architecture & Client-Side Business Logic

### 3.1 Existing Backend Architecture
**None.** There is currently no backend server, API gateway, microservice, REST/GraphQL endpoint, WebSocket connection, or remote persistence layer. All execution and persistence run locally on the client device.

### 3.2 Existing Client-Side Business Logic (`src/store.ts`)
Any future backend must preserve or replicate the following business rules currently implemented in `src/store.ts`:

1. **Daily / Weekly / Monthly / Yearly Rollover (`rollover`)**:
   - Date key `dayKey(d)` uses local calendar `YYYY-MM-DD`.
   - Week boundary `weekKey(key)` anchors to **Monday** (`d.getDay() + 6) % 7`).
   - Habit streak continuity checks `h.doneToday && lastActiveDate === yesterday` (using `Date.now() - 86400000`). If true, streak is preserved and `doneToday` resets to `false`; otherwise `streak` resets to `0`.
   - Monthly expense totals (`monthSpent` and `categories[].spent`) reset when `YYYY-MM` changes; transaction history (`transactions`) is **not** cleared on rollover.
   - Weekly fitness count (`weekSessions`) resets on Monday; `recentExercises` (PRs) persist across rollovers while `fitness.sets` clears daily.
   - Yearly books count (`readThisYear`) resets when `YYYY` changes; `shelf` and `currentlyReading` persist.
2. **Completion Rate (`completionRate(s)`)**:
   - Formula: `(completedTasks + doneTodayHabits) / (tasks.length + habits.length)`, returning `0` when both lists are empty. Used by `HomeScreen`, `InsightsScreen`, and `AmbientField` amplitude.
3. **Habit Streak Reinforcement (`toggleHabit`)**:
   - Checking a habit increments `streak += 1` and sets `bestStreak = Math.max(bestStreak, streak)`.
   - Unchecking decrements `streak = Math.max(0, streak - 1)` (does not reduce `bestStreak`).
   - Note: `HabitsScreen` renders the 30-day `ConsistencyStrip` by projecting backwards from `streak` and `doneToday` (`doneToday ? i < h.streak : i >= 1 && i <= h.streak`), rather than reading historical check-in logs.
4. **Fitness Set & Session Logic (`logSet`)**:
   - Uppercases `exercise`.
   - Checks `!s.fitness.sets.some(x => x.date === today)` — the **first set logged on a calendar day** increments `fitness.weekSessions` by `1`.
   - Prepends the `WorkoutSet` to `fitness.sets`, updates `lastWorkout = name`, and upserts `recentExercises` (updating `sets` count string `"N SET(S)"`, `topWeight` string `"X KG x Y REPS"`, and `pr` string `"X KG"` if `loadKg > (parseFloat(ex.pr) || 0)`).
5. **Book Desk Rotation (`startReading`, `startFromShelf`, `finishBook`, `updateBookPages`)**:
   - Only one book may occupy `books.currentlyReading` at a time. Starting a new book or promoting one from `shelf` automatically returns any active `currentlyReading` book to the front of `shelf` with `status: 'PLANNED'` (losing its `currentPage` progress).
   - `updateBookPages(delta)` clamps `currentPage` to `[0, totalPages]`.
   - `finishBook()` moves `currentlyReading` to the front of `shelf` with `status: 'COMPLETED'`, increments `readThisYear += 1`, and sets `currentlyReading = null`.
6. **Sleep Clock Parsing & Scoring (`parseClock`, `logSleep`)**:
   - `parseClock` accepts `H:MM`, `HH:MM`, `H.MM`, `HH.MM` with optional `AM`/`PM` (24-hour `0–23` when no suffix; 12-hour `1–12` when `AM`/`PM` present; minutes `0–59`).
   - Rejects unparseable strings or `bed === wake`.
   - Computes duration across midnight: `(((wake - bed) % 1440) + 1440) % 1440 / 60`.
   - Appends `{ day: weekdayShort, hours: round1dp }` to `sleep.history`, retaining only the last 7 entries (`slice(-7)`).
   - Recomputes `weeklyAverage` as `"XH YYM"` across `sleep.history` and `sleepScore = Math.round(Math.min(1, hours / user.sleepGoalHours) * 100)`.
7. **Text Normalization & Formatting**:
   - User-entered titles/descriptions/exercises/book metadata/next session are trimmed and converted to `.toUpperCase()` on write (except `user.name`, which is only `.trim()`med).
   - `formatNumber` uses `Math.round(n).toLocaleString('en-IN')`; `formatMoney` defaults currency to `'₹'`. (Note: `ExpensesScreen` locally uses `n.toLocaleString()` instead of `formatMoney`.)

### 3.3 Proposed Backend Architecture (Proposed)
To preserve the existing responsive offline-first UX while adding multi-device sync and database persistence:
- **Recommended Pattern:** REST (or tRPC/GraphQL) API server backed by PostgreSQL, paired with an **offline-first sync / hydration layer** inside `src/store.ts` (`hydrate()` fetches remote snapshot or syncs queued mutations; `commit()` applies optimistically locally and dispatches background API calls).
- **Proposed API Resource Groups:**
  - `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
  - `GET /state/bootstrap` (returns full `AppState`-shaped payload computed for the user's current `timezone` & local date)
  - `PATCH /users/me` (profile, goals, `reducedMotion`, `activeModules`)
  - `GET/POST/PATCH/DELETE /tasks`, `POST /tasks/:id/toggle`
  - `GET/POST/DELETE /habits`, `POST /habits/:id/toggle` (writes `habit_logs` and recalculates `streak`/`bestStreak`)
  - `GET/POST /water-logs`
  - `GET/POST /fitness/sets`, `PATCH /fitness/plan`
  - `GET/POST /expenses/transactions`, `PATCH /expenses/budget`, `GET/PATCH /expenses/categories`
  - `GET/POST/PATCH/DELETE /books`, `POST /books/:id/start`, `POST /books/:id/finish`, `PATCH /books/current/pages`
  - `GET/POST /sleep-logs`
  - `GET /users/me/export` & `POST /users/me/reset`

---

## 4. Existing Data Models, Entities & Relationships

All types below are defined verbatim in `src/store.ts`.

### 4.1 Root Store & UI State
- **`AppState`**: Root persisted object (`AsyncStorage` key `'promise_state_v2'`).
  - `lastActiveDate: string` (`YYYY-MM-DD`, initial `''`)
  - `user: User`
  - `tasks: Task[]`
  - `habits: Habit[]`
  - `water: { currentMl: number; goalMl: number; logs: WaterLog[] }`
  - `fitness: { lastWorkout: string; nextSession: string; weekSessions: number; weekGoal: number; recentExercises: Exercise[]; sets: WorkoutSet[] }`
  - `expenses: { monthBudget: number; monthSpent: number; todaySpent: number; categories: ExpenseCategory[]; transactions: Transaction[] }`
  - `books: { currentlyReading: CurrentBook | null; readThisYear: number; goalThisYear: number; shelf: Book[] }`
  - `sleep: { lastNightDuration: string; sleepScore: number; bedTime: string; wakeTime: string; weeklyAverage: string; history: SleepNight[] }`
- **`UIState`** (in-memory only, not persisted):
  - `hydrated: boolean` (initial `false`)
  - `quickLogOpen: boolean` (initial `false`)
  - `quickLogMode: 'menu' | 'task' | 'expense' | 'set'` (initial `'menu'`)
  - `toast: ToastState | null` (`{ id: number; message: string; undo?: () => void }`)

### 4.2 Entity Definitions & Defaults (`initialData`)

| Entity | Fields & Types | Defaults / Constraints Observed in Code |
|---|---|---|
| `User` | `name: string`, `email: string`, `timezone: string`, `currency: string`, `waterGoalMl: number`, `sleepGoalHours: number`, `reducedMotion: boolean`, `activeModules: Record<ModuleKey, boolean>` | `name: ''`, `email: ''`, `timezone: ''`, `currency: '₹'`, `waterGoalMl: 2500` (UI min `1000`, step `250`), `sleepGoalHours: 8` (UI range `5..10`, step `0.5`), `reducedMotion: false`, all 7 `activeModules` default `true`. `ModuleKey = 'tasks' \| 'habits' \| 'fitness' \| 'expenses' \| 'books' \| 'water' \| 'sleep'`. |
| `Task` | `id: string`, `title: string`, `category: string`, `priority: Priority`, `dueTime: string`, `completed: boolean` | `id` prefixed `'t_'`, `title` uppercase non-empty, `category` UI options: `FOCUS \| FITNESS \| FINANCE \| HEALTH`, `priority: 'HIGH' \| 'MEDIUM' \| 'LOW'`, `dueTime` defaults `'TODAY'`, `completed: false`. |
| `Habit` | `id: string`, `title: string`, `streak: number`, `bestStreak: number`, `doneToday: boolean`, `category: string` | `id` prefixed `'h_'`, `title` uppercase non-empty, `category` UI options: `HEALTH \| FITNESS \| RECOVERY \| DISCIPLINE \| FOCUS`, `streak: 0`, `bestStreak: 0`, `doneToday: false`. |
| `WaterLog` | `time: string`, `amount: number` | `time` is locale `HH:MM AM/PM` uppercase; `amount` UI buttons log `250`, `500`, or `750`. Cleared on daily rollover. |
| `Exercise` | `name: string`, `sets: string`, `topWeight: string`, `pr: string` | Stored in `fitness.recentExercises`. Matched by uppercase `name`. `sets` = `"N SET(S)"`, `topWeight` = `"X KG x Y REPS"`, `pr` = `"X KG"`. |
| `WorkoutSet` | `id: string`, `exercise: string`, `loadKg: number`, `reps: number`, `time: string`, `date: string` | `id` prefixed `'w_'`, `loadKg >= 0`, `reps > 0`, `date` = `YYYY-MM-DD`, `time` = locale `HH:MM AM/PM`. Cleared on daily rollover. |
| `ExpenseCategory` | `name: string`, `spent: number`, `budget: number` | 5 seeded defaults: `'FOOD & GROCERIES'`, `'TRANSPORT'`, `'BILLS & UTILITIES'`, `'HEALTH & FITNESS'`, `'OTHER'` (all `spent: 0, budget: 0`). |
| `Transaction` | `id: string`, `desc: string`, `amount: number`, `category: string`, `time: string` | `id` prefixed `'e_'`, `amount > 0`, `category` matches `ExpenseCategory.name`, `time` = `"MON DD, HH:MM AM/PM"`. |
| `Book` | `title: string`, `author: string`, `pages: number`, `status: 'COMPLETED' \| 'PLANNED' \| 'READING'` | Stored in `books.shelf`. Note: UI/actions only put `'PLANNED'` or `'COMPLETED'` in `shelf`; active reading is in `currentlyReading`. |
| `CurrentBook` | `title: string`, `author: string`, `currentPage: number`, `totalPages: number`, `startedDate: string` | `totalPages >= 1`, `0 <= currentPage <= totalPages`, `startedDate` = `"MON DD"`. |
| `SleepNight` | `day: string`, `hours: number` | Stored in `sleep.history` (max 7 items). `day` = 3-letter uppercase weekday (`'MON'`, etc.), `hours` rounded to 1 decimal place. |

### 4.3 Implicit Relationships in Current Store
- **User ↔ Water Goal Synchronization:** `User.waterGoalMl` and `water.goalMl` are stored separately; `actions.updateUser` synchronizes `s.water.goalMl = patch.waterGoalMl` when `waterGoalMl` is updated.
- **User ↔ Modules:** `User.activeModules` gates rendering on `HomeScreen` and `InsightsScreen` (data inside disabled modules is retained, not deleted).
- **ExpenseCategory ↔ Transaction:** `Transaction.category` references `ExpenseCategory.name` (string match in `addExpense`).
- **Exercise ↔ WorkoutSet:** `WorkoutSet.exercise` matches `Exercise.name` (uppercase string); `setsToday` is derived by filtering `fitness.sets` by `exercise === name` (which works only because `fitness.sets` is emptied on daily rollover).
- **Book ↔ CurrentBook:** `books.currentlyReading` is the single active book (`READING`), while `books.shelf` holds `PLANNED` and `COMPLETED` books; `startReading`, `startFromShelf`, and `finishBook` move records between the two fields.

---

## 5. Data Read, Write, Update & Delete (CRUD) Inventory

### 5.1 Persistence Layer (`src/store.ts`)
- **Read:** `hydrate()` calls `AsyncStorage.getItem('promise_state_v2')` once at app startup (`RootLayout`).
- **Write:** `persist()` calls `AsyncStorage.setItem('promise_state_v2', JSON.stringify(state))` on:
  - Every `commit(...)` invocation
  - `applyRollover()` when `lastActiveDate !== dayKey()`
  - Toast `undo()` callback restoring `prev` snapshot
- **Export:** `actions.exportData()` reads in-memory `state` and passes `JSON.stringify(state, null, 2)` to `Share.share(...)`.

### 5.2 Store Actions Inventory (`actions` in `src/store.ts`)

| Action | Op | State Paths Mutated | Toast / Undoable |
|---|---|---|---|
| `addTask` | Create | `tasks` (unshift) | `'TASK RECORDED'` / Yes |
| `toggleTask` | Update | `tasks[i].completed` | `'TASK FULFILLED'` or `'TASK REOPENED'` / Yes |
| `deleteTask` | Delete | `tasks` (filter out) | `'TASK REMOVED'` / Yes |
| `addHabit` | Create | `habits` (push) | `'HABIT ADDED'` / Yes |
| `toggleHabit` | Update | `habits[i].doneToday`, `streak`, `bestStreak` | `'HABIT STREAK REINFORCED'` or `'HABIT UNCHECKED'` / Yes |
| `deleteHabit` | Delete | `habits` (filter out) | `'HABIT REMOVED'` / Yes |
| `logWater` | Create/Update | `water.currentMl`, `water.logs` (unshift) | `'+{ml}ML WATER RECORDED'` / Yes |
| `addExpense` | Create/Update | `expenses.transactions` (unshift), `monthSpent`, `todaySpent`, `categories[i].spent` | `'{currency}{amt} LOGGED'` / Yes |
| `setBudget` | Update | `expenses.monthBudget` | `'BUDGET SAVED'` / **No** |
| `logSet` | Create/Update | `fitness.sets` (unshift), `weekSessions`, `lastWorkout`, `recentExercises` (upsert) | `'SET RECORDED: ...'` / Yes |
| `setNextSession` | Update | `fitness.nextSession` | `'SESSION PLANNED'` / **No** |
| `updateBookPages` | Update | `books.currentlyReading.currentPage` | `'PAGE X OF Y SAVED'` / **No** |
| `addBook` | Create | `books.shelf` (push `'PLANNED'`) | `'BOOK ADDED TO SHELF'` / Yes |
| `startReading` | Create/Update | `books.currentlyReading`, `books.shelf` (demotes current book to `'PLANNED'`) | `'NOW READING'` / Yes |
| `startFromShelf` | Update | `books.shelf` (splice + optional unshift), `books.currentlyReading` | `'NOW READING'` / Yes |
| `finishBook` | Update | `books.shelf` (unshift `'COMPLETED'`), `readThisYear`, `currentlyReading = null` | `'BOOK FINISHED'` / Yes |
| `logSleep` | Create/Update | `sleep.history` (push + `slice(-7)`), `lastNightDuration`, `bedTime`, `wakeTime`, `weeklyAverage`, `sleepScore` | `'SLEEP LOGGED: ...'` / Yes |
| `updateUser` | Update | `user.*` (partial), `water.goalMl` (if `waterGoalMl` patched) | `'PREFERENCE SAVED'` / **No** |
| `toggleModule` | Update | `user.activeModules[key]` | `'MODULE UPDATED'` / **No** |
| `resetAll` | Delete/Reset | Entire `AppState` overwritten with `initialData` | `'SYSTEM RE-INITIALIZED'` / **No** |
| `rollover` | Update/Reset | `lastActiveDate`, daily/weekly/monthly/yearly counters | Silent |

### 5.3 Component & Screen Data Access Map

| File | Reads (`useStore` / `useUI`) | Writes / Mutates (`actions.*`) |
|---|---|---|
| `app/_layout.tsx` | `useUI().hydrated` | `hydrate()`, `actions.rollover()` |
| `app/(tabs)/_layout.tsx` | `user.name` | — |
| `src/components/AmbientField.tsx` | `user.reducedMotion`, `completionRate(s)` | — |
| `src/components/QuickLog.tsx` | `useUI()`, `user.currency`, `expenses.categories`, `fitness.recentExercises` | `addTask`, `addExpense`, `logWater`, `logSet`, `setQuickLogMode`, `closeQuickLog` |
| `src/components/ToastHost.tsx` | `useUI().toast` | `dismissToast`, `toast.undo()` |
| `src/components/ui.tsx` (`Screen`) | — | `openQuickLog()` |
| `app/(tabs)/index.tsx` | Full `AppState` (all 7 modules + `user`) | `openQuickLog`, `toggleTask`, `toggleHabit`, `logWater` |
| `app/(tabs)/tasks.tsx` | `tasks`, `user.reducedMotion` | `openQuickLog('task')`, `toggleTask`, `deleteTask` |
| `app/(tabs)/habits.tsx` | `habits` | `addHabit`, `toggleHabit`, `deleteHabit` |
| `app/(tabs)/insights.tsx` | Full `AppState` (read-only derived metrics) | — |
| `app/(tabs)/profile.tsx` | `user` | `updateUser`, `toggleModule`, `exportData`, `resetAll` |
| `app/fitness.tsx` | `fitness` | `openQuickLog('set')`, `setNextSession` |
| `app/expenses.tsx` | `expenses`, `user.currency` | `openQuickLog('expense')`, `setBudget` |
| `app/books.tsx` | `books` | `updateBookPages`, `addBook`, `startReading`, `startFromShelf`, `finishBook` |
| `app/water.tsx` | `water`, `user.reducedMotion` | `logWater` |
| `app/sleep.tsx` | `sleep`, `user.sleepGoalHours` | `logSleep` |

---

## 6. User Roles, Permissions & Authentication

### 6.1 Implemented Authentication & Session Security
- **Provider:** Supabase Auth (`auth.users`) via `src/services/auth.service.ts` and `src/context/AuthContext.tsx`.
- **Auth Flows (`app/(auth)/`):**
  - Registration (`register.tsx`) with email verification support (`resendVerification`) and automatic `profiles` + `fitness_plans` + default `expense_categories` provisioning via the `on_auth_user_created` database trigger.
  - Email/password sign-in (`login.tsx`) and logout (`profile.tsx` -> `signOut()`).
  - Password recovery (`forgot-password.tsx` + `reset-password.tsx` handling `PASSWORD_RECOVERY` events and deep links).
  - Protected route guard in `app/_layout.tsx` redirecting unauthenticated users to `/login`.
  - Session restoration and expiration detection (`isSessionExpiredError`).
- **Session Persistence (`src/lib/supabase.ts`):**
  - Native iOS/Android: Chunked `expo-secure-store` adapter (1,800-byte chunks to stay below Android's 2,048-byte Keystore limit). Passwords and auth tokens are never stored in `AsyncStorage`.
  - Web: `window.localStorage` (as `SecureStore` is unavailable on web).
- **Row-Level Security (`supabase/migrations/20261213000002_rls_policies.sql`):**
  - RLS enabled on all 13 tables using `auth.uid()`.
  - Composite foreign keys (`(habit_id, user_id)`, `(exercise_id, user_id)`, `(category_id, user_id)`) plus `EXISTS` RLS checks prevent cross-user references.
- **Android Permissions (`app.json`):** `android.permission.INTERNET` has been removed from `android.blockedPermissions` so Android can communicate with Supabase.

---

## 7. Environment Variables, External Services & Integrations

- **Environment Variables (`.env.example`):**
  - `EXPO_PUBLIC_SUPABASE_URL` — Supabase project URL
  - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable/anon key (**never** expose `service_role` in the Expo client)
- **Backend Services:** Supabase (Auth + PostgreSQL + PostgREST + RPCs).
- **Platform/OS Integrations:**
  - `@react-native-async-storage/async-storage`: Offline local state cache (`promise_state_v2_<userId>`), sync queue (`promise_sync_queue_v1`), and migration ledger (`promise_migration_status_v1`).
  - `expo-secure-store`: Encrypted native session storage (`iOS` Keychain / `Android` Keystore).
  - `react-native` `Share.share`, `AppState`, `AccessibilityInfo`, `expo-linking`, `expo-font`.

---

## 8. Project Folder Structure & Important Files

```text
promise/
├── app/
│   ├── _layout.tsx            # Root AuthProvider, protected route guard, QuickLog, MigrationSheet, ToastHost
│   ├── (auth)/                # Centered auth routes: login.tsx, register.tsx, forgot-password.tsx, reset-password.tsx
│   ├── (tabs)/                # Home (+100/+250/+500ml), Tasks, Habits (edit/delete/history), Insights, Profile (reading goal, avatar, password reset, sync)
│   ├── workout-split.tsx      # Custom 7-day workout split configuration screen
│   └── *.tsx                  # Module screens: fitness (split logger + analytics), expenses, books, water (+100ml), sleep (TimePicker + edit)
├── src/
│   ├── context/AuthContext.tsx # Session bootstrap, auth state listener, foreground/online sync triggers
│   ├── lib/
│   │   ├── supabase.ts        # Supabase client + chunked SecureStore adapter + AppState auto-refresh
│   │   ├── dates.ts           # Local calendar keys, Monday weekKey, habit streak math, sleep clock & formatters
│   │   ├── errors.ts          # Centralized Auth/PostgREST/Network/SessionExpired error normalizers
│   │   └── id.ts              # RFC 4122 v4 UUID generator & validator
│   ├── services/
│   │   ├── auth.service.ts    # Sign-up, sign-in, sign-out, verification, password recovery
│   │   ├── profile.service.ts # Profile updates, Storage avatar upload/signed URL, password-verified reset, bootstrap
│   │   ├── sync.service.ts    # Persistent offline FIFO queue, coalescing, retry & status tracking
│   │   ├── migration.service.ts # First-time promise_state_v2 detection & atomic cloud migration
│   │   └── *.service.ts       # Module services: tasks, habits, water, fitness (split + set edit), expenses, books, sleep (edit/delete)
│   ├── types/
│   │   ├── app.ts             # Shared frontend domain types
│   │   └── database.ts        # Strictly typed Supabase Database schema & RPC signatures
│   ├── components/
│   │   ├── MigrationSheet.tsx # Interactive local-to-cloud import/skip sheet on first sign-in
│   │   ├── TimePicker.tsx     # Scrollable alarm-style hour/minute/AM-PM picker
│   │   ├── HabitEditor.tsx    # Create/edit habit modal sheet
│   │   ├── HabitHistoryEditor.tsx # 42-day scrollable habit historical completion editor
│   │   ├── ProfileImagePicker.tsx # Gallery picker, preview, upload & remove for `profile-avatars`
│   │   ├── WorkoutSplitBuilder.tsx # 7-day split configuration & weekly overview
│   │   ├── WorkoutDayEditor.tsx    # Per-day workout name, rest toggle & exercise list
│   │   ├── ExerciseEditor.tsx      # Exercise name, target sets & target reps editor
│   │   ├── WorkoutSetLogger.tsx    # Stepper-based completed set logger & editor against split targets
│   │   ├── FitnessProgressCharts.tsx # Date-filtered workout frequency, exercise sets, weight & rep charts
│   │   └── ...                # ui.tsx, QuickLog.tsx, ToastHost.tsx, AmbientField.tsx
│   ├── store.ts               # Offline-first external store, optimistic mutations, undo compensation, rollover
│   └── theme.ts               # Locked PROMISE design tokens
├── supabase/
│   ├── migrations/
│   │   ├── 20261213000001_initial_schema.sql      # 13 PostgreSQL tables, constraints, composite FKs, indexes
│   │   ├── 20261213000002_rls_policies.sql        # RLS policies across all 13 tables
│   │   ├── 20261213000003_triggers_and_rpcs.sql   # updated_at, handle_new_user, atomic RPCs & migration RPC
│   │   ├── 20261213000004_fixes.sql               # rpc_toggle_habit constraint fix & category seed guard
│   │   ├── 20261213000005_import_once.sql         # Single-run local migration lock (`local_migrated_at`)
│   │   └── 20261214000001_phase2_features.sql     # Phase 2: `profile-avatars` bucket/RLS, workout split tables/RPC, set edit RPC, historical habit RPC, full reset RPC
│   └── tests/
│       └── rls_two_user_test.sql                  # Rolled-back two-user RLS isolation & RPC test script
├── tests/
│   └── run-backend-tests.cjs  # Automated Node test suite (npm test)
├── .env.example               # Required EXPO_PUBLIC_SUPABASE_* template
├── app.json                   # Expo config (expo-secure-store & expo-image-picker plugins, INTERNET unblocked)
└── package.json               # Dependencies and scripts (typecheck, test, start, build:apk)
```

---

## 9. Database Requirements (Proposed)

> [!NOTE]
> The schema below is **proposed** (not implemented). It is inferred from `src/store.ts` and all screen components, preserving current UI behaviors while fixing ephemeral-data limitations (e.g., retaining historical water logs, sleep logs beyond 7 nights, and habit completion dates for real 30-day consistency calculation).

### 9.1 Proposed Relational Schema (PostgreSQL)

#### 1. `users`
Stores authentication identity (`auth`), profile info (`User`), and module/goal preferences.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `email` `VARCHAR(255) UNIQUE NOT NULL` (currently optional `''` in local mode; required for auth)
- `password_hash` `TEXT` (nullable if OAuth/passwordless is used)
- `name` `VARCHAR(120) NOT NULL DEFAULT ''`
- `timezone` `VARCHAR(64) NOT NULL DEFAULT 'UTC'` (critical for server-side daily/weekly/monthly rollover aligned to user local midnight)
- `currency` `VARCHAR(8) NOT NULL DEFAULT '₹'`
- `water_goal_ml` `INTEGER NOT NULL DEFAULT 2500 CHECK (water_goal_ml >= 1000)`
- `sleep_goal_hours` `NUMERIC(3,1) NOT NULL DEFAULT 8.0 CHECK (sleep_goal_hours >= 5.0 AND sleep_goal_hours <= 10.0)`
- `fitness_week_goal` `INTEGER NOT NULL DEFAULT 4 CHECK (fitness_week_goal >= 1)`
- `books_yearly_goal` `INTEGER NOT NULL DEFAULT 12 CHECK (books_yearly_goal >= 1)`
- `reduced_motion` `BOOLEAN NOT NULL DEFAULT FALSE`
- `active_modules` `JSONB NOT NULL DEFAULT '{"tasks":true,"habits":true,"fitness":true,"expenses":true,"books":true,"water":true,"sleep":true}'`
- `last_active_date` `DATE`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### 2. `tasks`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `title` `TEXT NOT NULL CHECK (length(trim(title)) > 0)`
- `category` `VARCHAR(40) NOT NULL` (`FOCUS`, `FITNESS`, `FINANCE`, `HEALTH`)
- `priority` `VARCHAR(10) NOT NULL CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW'))`
- `due_time` `VARCHAR(40) NOT NULL DEFAULT 'TODAY'`
- `completed` `BOOLEAN NOT NULL DEFAULT FALSE`
- `completed_at` `TIMESTAMPTZ`
- `sort_order` `INTEGER NOT NULL DEFAULT 0` (preserves `unshift` newest-first order)
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indexes:** `INDEX idx_tasks_user_completed (user_id, completed, created_at DESC)`

#### 3. `habits` & `habit_logs`
- **`habits`**:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `title` `TEXT NOT NULL CHECK (length(trim(title)) > 0)`
  - `category` `VARCHAR(40) NOT NULL` (`HEALTH`, `FITNESS`, `RECOVERY`, `DISCIPLINE`, `FOCUS`)
  - `current_streak` `INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0)`
  - `best_streak` `INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= current_streak)`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - **Index:** `INDEX idx_habits_user (user_id, created_at ASC)`
- **`habit_logs`** *(proposed addition to back the 30-day `ConsistencyStrip` with real history instead of streak projection)*:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `habit_id` `UUID NOT NULL REFERENCES habits(id) ON DELETE CASCADE`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `completed_date` `DATE NOT NULL`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - **Constraints:** `UNIQUE (habit_id, completed_date)`
  - **Index:** `INDEX idx_habit_logs_user_date (user_id, completed_date DESC)`

#### 4. `water_logs`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `amount_ml` `INTEGER NOT NULL CHECK (amount_ml > 0)`
- `local_date` `DATE NOT NULL` (allows summing `today` for `water.currentMl` without deleting history)
- `logged_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `INDEX idx_water_logs_user_date (user_id, local_date DESC, logged_at DESC)`

#### 5. `fitness_plans`, `exercises` & `workout_sets`
- **`fitness_plans`** (1-to-1 with `users`):
  - `user_id` `UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE`
  - `next_session` `TEXT NOT NULL DEFAULT ''`
  - `last_workout` `TEXT NOT NULL DEFAULT ''`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **`exercises`** (maps to `fitness.recentExercises` & PR tracking):
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `name` `VARCHAR(120) NOT NULL`
  - `pr_kg` `NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (pr_kg >= 0)`
  - `last_top_load_kg` `NUMERIC(6,2) NOT NULL DEFAULT 0`
  - `last_top_reps` `INTEGER NOT NULL DEFAULT 0`
  - `last_logged_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - **Constraints:** `UNIQUE (user_id, name)`
  - **Index:** `INDEX idx_exercises_user_recent (user_id, last_logged_at DESC)`
- **`workout_sets`**:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `exercise_id` `UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE`
  - `load_kg` `NUMERIC(6,2) NOT NULL CHECK (load_kg >= 0)`
  - `reps` `INTEGER NOT NULL CHECK (reps > 0)`
  - `local_date` `DATE NOT NULL` (used to count distinct training days per Monday-anchored week for `weekSessions` and filter today's `sets`)
  - `logged_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - **Index:** `INDEX idx_workout_sets_user_date (user_id, local_date DESC, logged_at DESC)`

#### 6. `expense_budgets`, `expense_categories` & `expense_transactions`
- **`expense_budgets`**:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `year_month` `CHAR(7) NOT NULL` (`YYYY-MM`)
  - `month_budget` `NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (month_budget >= 0)`
  - **Constraints:** `UNIQUE (user_id, year_month)`
- **`expense_categories`**:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `name` `VARCHAR(80) NOT NULL`
  - `budget` `NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (budget >= 0)`
  - `sort_order` `INTEGER NOT NULL DEFAULT 0`
  - **Constraints:** `UNIQUE (user_id, name)`
- **`expense_transactions`**:
  - `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  - `category_id` `UUID NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT`
  - `description` `TEXT NOT NULL CHECK (length(trim(description)) > 0)`
  - `amount` `NUMERIC(12,2) NOT NULL CHECK (amount > 0)`
  - `local_date` `DATE NOT NULL`
  - `occurred_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
  - **Indexes:**
    - `INDEX idx_tx_user_occurred (user_id, occurred_at DESC)`
    - `INDEX idx_tx_user_date (user_id, local_date)` (aggregates `todaySpent` and `monthSpent` / per-category `spent`)

#### 7. `books`
Unifies `books.currentlyReading` and `books.shelf` into one table using `status`.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `title` `TEXT NOT NULL CHECK (length(trim(title)) > 0)`
- `author` `TEXT NOT NULL CHECK (length(trim(author)) > 0)`
- `total_pages` `INTEGER NOT NULL CHECK (total_pages >= 1)`
- `current_page` `INTEGER NOT NULL DEFAULT 0 CHECK (current_page >= 0 AND current_page <= total_pages)`
- `status` `VARCHAR(12) NOT NULL CHECK (status IN ('PLANNED', 'READING', 'COMPLETED'))`
- `started_date` `DATE`
- `completed_at` `TIMESTAMPTZ`
- `shelf_order` `INTEGER NOT NULL DEFAULT 0`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `CREATE UNIQUE INDEX idx_books_one_reading_per_user ON books (user_id) WHERE status = 'READING';` (enforces the single `currentlyReading` book invariant)
  - `INDEX idx_books_user_status (user_id, status, completed_at DESC)` (supports shelf rendering and `readThisYear` count)

#### 8. `sleep_logs`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id` `UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `local_date` `DATE NOT NULL` (wake-up date)
- `bed_minutes` `SMALLINT NOT NULL CHECK (bed_minutes BETWEEN 0 AND 1439)`
- `wake_minutes` `SMALLINT NOT NULL CHECK (wake_minutes BETWEEN 0 AND 1439)`
- `duration_hours` `NUMERIC(4,1) NOT NULL CHECK (duration_hours > 0 AND duration_hours < 24)`
- `sleep_score` `SMALLINT NOT NULL CHECK (sleep_score BETWEEN 0 AND 100)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraints:** `CHECK (bed_minutes <> wake_minutes)`
- **Index:** `INDEX idx_sleep_logs_user_date (user_id, local_date DESC, created_at DESC)` (fetch last 7 entries for `sleep.history`)

### 9.2 Client-Server Hydration Contract Notes
To keep existing screens (`HomeScreen`, `InsightsScreen`, etc.) unchanged when introducing a backend:
- Derived summary fields currently stored in `AppState` (`water.currentMl`, `expenses.todaySpent`, `expenses.monthSpent`, `expenses.categories[].spent`, `fitness.weekSessions`, `books.readThisYear`, `sleep.weeklyAverage`, `sleep.lastNightDuration`, `sleep.sleepScore`) should be **computed on the server** from the normalized tables using the user's `timezone` and returned in the `AppState` shape on bootstrap/sync.
- Undoable mutations (`ToastHost` `UNDO`) require either a short-lived client undo window before syncing or `DELETE`/revert endpoints for each resource.

---

## 10. Missing Implementations, Discrepancies & Pre-Production Checklist

The following gaps and behaviors were observed directly in the source code and configuration:

1. **No Backend, Database, or Authentication:** Zero server infrastructure, API client, or auth flow exists.
2. **Uneditable User Profile Fields:** `User.email`, `User.timezone`, and `User.currency` are rendered in `ProfileScreen` (when non-empty) and used across screens, but `ProfileScreen` only provides UI to edit `name`, `waterGoalMl`, `sleepGoalHours`, `reducedMotion`, and `activeModules`.
3. **Hardcoded / Uneditable Goals & Budgets:**
   - `fitness.weekGoal` is fixed at `4` with no UI to change it.
   - `books.goalThisYear` is fixed at `12` with no UI to change it.
   - `expenses.categories` is seeded with 5 fixed categories whose `budget` field is `0`; `ExpensesScreen` renders per-category budget progress bars when `c.budget > 0`, but there is no UI to add/remove categories or set per-category budgets.
4. **Missing Edit/Delete Flows:**
   - No delete or edit actions exist for `water.logs`, `expenses.transactions`, `fitness.sets`, `fitness.recentExercises`, `books.shelf`, or `sleep.history`.
   - `Tasks` and `Habits` support creation and deletion, but not editing existing titles/categories/priorities/due times.
5. **Ephemeral History Limitations:**
   - `HabitsScreen` `ConsistencyStrip` projects the past 30 days from `streak` and `doneToday` rather than actual historical completion dates; breaking a streak erases visual history of prior completions.
   - `WaterScreen` clears `water.logs` at midnight rollover.
   - `SleepScreen` truncates `sleep.history` to the latest 7 entries (`slice(-7)`) and stores only 3-letter weekday labels (`'MON'`), not calendar dates.
6. **Locale Formatting Inconsistency:** `src/store.ts` (`formatNumber` / `formatMoney`) formats using `'en-IN'`, whereas `app/expenses.tsx` defines a local `money()` helper using `n.toLocaleString()` (runtime default locale).
7. **Book Shelf Identification & Progress Loss:** `Book` objects in `books.shelf` lack an `id` (keyed by `${bk.title}-${i}` in `BooksScreen`), and `startReading` / `startFromShelf` discard `currentPage` when returning an active book to the shelf as `PLANNED`.
8. **Rollover Edge Cases:** `rollover()` computes `yesterday` via `Date.now() - 86400000` (which can skip or repeat a day across DST boundaries) and only fires on `hydrate()` or `AppState` `'active'` transitions (no midnight timer if the app remains open in the foreground past 00:00).
9. **Client-Side IDs & Display Timestamps:** `newId()` produces non-UUID strings (`prefix_timestamp_rand`), and `WaterLog.time`, `WorkoutSet.time`, `Transaction.time`, and `CurrentBook.startedDate` store formatted display strings instead of ISO-8601 timestamps.
10. **Data Import / Web Export:** `actions.exportData()` uses React Native `Share.share` (intended for native share sheets; no file-download fallback on web and no JSON import/restore UI).
11. **Testing & Typechecking:** There are no unit, integration, or E2E tests in the repository. `npm run typecheck` (`tsc --noEmit`) is the only verification script.
12. **Store Undo Side-Effect Detail:** In `commit()`, `undo()` sets `state = prev; persist(); setUI({ toast: null });` — `emit()` is triggered indirectly via `setUI` rather than directly after restoring `state`.
13. **Android Release Readiness (`app.json` & `package.json`):**
    - `npm run build:apk` signs with the debug keystore; Play Store distribution requires a production release keystore.
    - `android.blockedPermissions` blocks `INTERNET`, which must be removed before introducing API networking.
    - `experiments.typedRoutes` is `false`.

---

## 11. Supabase Setup, Build, Run & Verification

### Requirements
- Node.js 20 or newer
- A Supabase project (PostgreSQL + Auth enabled)
- For Android APK builds: Android Studio (Android SDK + Java)

### 1. Provision Supabase Database & Auth
1. Create a new Supabase project in the Supabase Dashboard.
2. Open the **SQL Editor** (or use `supabase db push` with Supabase CLI) and execute all migrations in chronological order:
   1. `supabase/migrations/20261213000001_initial_schema.sql`
   2. `supabase/migrations/20261213000002_rls_policies.sql`
   3. `supabase/migrations/20261213000003_triggers_and_rpcs.sql`
   4. `supabase/migrations/20261213000004_fixes.sql`
   5. `supabase/migrations/20261213000005_import_once.sql`
   6. `supabase/migrations/20261214000001_phase2_features.sql`
3. Verify RLS isolation between two test users by running `supabase/tests/rls_two_user_test.sql` in the SQL Editor (runs inside a rolled-back transaction).
4. In **Authentication -> URL Configuration**, add your redirect URLs:
   - Native deep links: `promise://login`, `promise://reset-password`
   - Web local dev: `http://localhost:8081/login`, `http://localhost:8081/reset-password`
5. Copy `.env.example` to `.env` and fill in your project credentials:
   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
   ```

### 2. Run Locally
```bash
npm ci
npm run web       # run in browser via Metro (react-native-web)
npm start         # start Expo dev server (scan QR code with Expo Go)
```

### 3. Verify TypeScript & Tests
```bash
npm run typecheck # runs tsc --noEmit
npm test          # runs tests/run-backend-tests.cjs (unit, sync queue, SecureStore, store & rollover tests)
```

### 4. Build Android APK
```bash
npm ci
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
npm run build:apk
```
Output APK: `android/app/build/outputs/apk/release/app-release.apk` (`android/` is generated by `npm run prebuild:android` and excluded via `.gitignore`).
