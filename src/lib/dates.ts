const pad = (n: number) => String(n).padStart(2, '0');

export function resolveTimezone(preferred?: string): string {
  if (preferred && preferred.trim()) return preferred.trim();
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function yesterdayKey(d = new Date()): string {
  const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return dayKey(prev);
}

export function weekKey(key: string): string {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday anchor
  return dayKey(d);
}

export function yearMonthKey(key = dayKey()): string {
  return key.slice(0, 7);
}

export function yearKey(key = dayKey()): string {
  return key.slice(0, 4);
}

/** Accepts 23:15, 7:05, 11:15 PM or 7.05 am. Returns minutes after midnight, or null. */
export function parseClock(text: string): number | null {
  const m = text.trim().toUpperCase().match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === 'PM' ? 12 : 0);
  } else if (h > 23) return null;
  return h * 60 + min;
}

export function clock12(mins: number): string {
  const h = Math.floor(mins / 60);
  return `${pad(((h + 11) % 12) + 1)}:${pad(mins % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}

export function durationLabel(hours: number): string {
  return `${Math.floor(hours)}H ${pad(Math.round((hours % 1) * 60) % 60)}M`;
}

export function shortDate(d = new Date()): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
}

export function nowTime(d = new Date()): string {
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).toUpperCase();
}

export function formatIsoTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? nowTime() : nowTime(d);
}

export function formatIsoShortDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? `${shortDate()}, ${nowTime()}` : `${shortDate(d)}, ${nowTime(d)}`;
}

export function formatLocalDateShort(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? shortDate() : shortDate(d);
}

export function weekdayShortFromDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  }
  return d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
}

export function shiftDateKey(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return dayKey(d);
}

/** Monday = 0 .. Sunday = 6 for a YYYY-MM-DD local date string. */
export function mondayDayIndex(dateStr = dayKey()): number {
  const d = new Date(`${dateStr}T12:00:00`);
  return (d.getDay() + 6) % 7;
}

/**
 * Computes doneToday, currentStreak, and bestStreak from a set/array of YYYY-MM-DD dates,
 * matching PostgreSQL `rpc_toggle_habit` logic identically.
 */
export function computeHabitStreaks(
  datesInput: Iterable<string>,
  today = dayKey(),
): { doneToday: boolean; streak: number; bestStreak: number } {
  const set = new Set(Array.from(datesInput).filter((d) => d <= today));
  const doneToday = set.has(today);
  const anchor = doneToday ? today : shiftDateKey(today, -1);

  let streak = 0;
  let cursor = anchor;
  while (set.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  const sorted = Array.from(set).sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of sorted) {
    if (prev && shiftDateKey(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  return {
    doneToday,
    streak,
    bestStreak: Math.max(best, streak),
  };
}
