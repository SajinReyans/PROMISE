import { useCallback, useEffect, useRef, useState } from 'react';

export interface FlameCelebrationInput {
  habitId: string;
  habitName: string;
  streak: number;
  dateKey: string;
}

export interface FlameCelebrationEvent extends FlameCelebrationInput {
  key: string;
  message: string;
}

const MULTI_DAY_TEMPLATES = [
  (n: number) => `You're building consistency! ${n} days strong.`,
  (n: number) => `Keep the momentum alive! ${n} days of commitment.`,
  (n: number) => `Another day, another win! ${n} days strong.`,
  (n: number) => `Small steps, powerful progress! ${n} days completed.`,
  (n: number) => `You're showing up for yourself! ${n} days strong.`,
] as const;

export function formatCelebrationMessage(habitId: string, streak: number): string {
  const safeStreak = Math.max(1, Math.round(streak));
  if (safeStreak === 1) {
    return 'Day 1 locked in! 1 day strong.';
  }
  let hash = safeStreak;
  for (let i = 0; i < habitId.length; i += 1) {
    hash = (hash * 31 + habitId.charCodeAt(i)) >>> 0;
  }
  const template = MULTI_DAY_TEMPLATES[hash % MULTI_DAY_TEMPLATES.length];
  return template(safeStreak);
}

/**
 * Pure FIFO queue reducer/controller, testable outside React as well as inside the hook.
 */
export class FlameQueueController {
  private active: FlameCelebrationEvent | null = null;
  private queue: FlameCelebrationEvent[] = [];
  private celebratedKeys = new Set<string>();

  enqueue(input: FlameCelebrationInput): FlameCelebrationEvent | null {
    const key = `${input.habitId}:${input.dateKey}`;
    // Once per habit per day: ignores double taps, repeat callbacks, and re-checks.
    if (this.celebratedKeys.has(key)) return null;
    this.celebratedKeys.add(key);

    const event: FlameCelebrationEvent = {
      ...input,
      habitName: input.habitName.trim().toUpperCase(),
      streak: Math.max(1, Math.round(input.streak)),
      key,
      message: formatCelebrationMessage(input.habitId, input.streak),
    };

    if (this.active === null) {
      this.active = event;
    } else {
      this.queue.push(event);
    }
    return this.active;
  }

  advance(): FlameCelebrationEvent | null {
    this.active = this.queue.shift() ?? null;
    return this.active;
  }

  getActive(): FlameCelebrationEvent | null {
    return this.active;
  }

  getQueued(): readonly FlameCelebrationEvent[] {
    return this.queue;
  }

  clearPending(): void {
    this.active = null;
    this.queue = [];
  }
}

/**
 * Decides WHEN the flame plays and enforces a strict FIFO sequential queue.
 * Call `celebrate` only from the user's own today-completion tap handler,
 * never from data loading, background sync, historical edits, or state-watching effects.
 */
export function useFlameCelebration() {
  const controllerRef = useRef<FlameQueueController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new FlameQueueController();
  }
  const mountedRef = useRef(true);
  const [active, setActive] = useState<FlameCelebrationEvent | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.clearPending();
    };
  }, []);

  const celebrate = useCallback((input: FlameCelebrationInput): boolean => {
    const controller = controllerRef.current!;
    const hadActive = controller.getActive() !== null;
    const nextActive = controller.enqueue(input);
    if (!nextActive) return false;
    if (!hadActive && mountedRef.current) {
      setActive(nextActive);
    }
    return true;
  }, []);

  const onFinish = useCallback(() => {
    const next = controllerRef.current?.advance() ?? null;
    if (mountedRef.current) {
      setActive(next);
    }
  }, []);

  return {
    celebrate,
    activeCelebration: active,
    flameProps: {
      playKey: active?.key ?? null,
      habitName: active?.habitName ?? null,
      streak: active?.streak ?? null,
      message: active?.message ?? null,
      onFinish,
    },
  };
}
