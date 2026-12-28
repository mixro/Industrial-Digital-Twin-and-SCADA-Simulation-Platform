import { create } from 'zustand';
import { LESSONS } from './lessons';

const KEY = 'scada.learn.v1';

interface Progress {
  /** Lesson being followed; its guide is shown on every page. */
  active: string | null;
  /** Current step per lesson. The index after the last step is the question. */
  step: Record<string, number>;
  /** Tasks seen done on the live plant, keyed by taskKey(). */
  tasks: Record<string, boolean>;
  /** Finished lesson IDs. */
  done: string[];
}

interface LearnStore extends Progress {
  /** Follow a lesson from where it was left. */
  open(lesson: string): void;
  restart(lesson: string): void;
  goTo(lesson: string, step: number): void;
  completeTask(key: string): void;
  finish(lesson: string): void;
  close(): void;
}

export const taskKey = (lesson: string, step: number) => `${lesson}:${step}`;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Saved progress may come from an older version of the course, so keep only what still fits it. */
export function parseProgress(raw: string | null): Progress {
  const empty: Progress = { active: null, step: {}, tasks: {}, done: [] };
  try {
    const p: unknown = JSON.parse(raw ?? 'null');
    if (!isRecord(p)) return empty;
    const step = isRecord(p.step) ? p.step : {};
    const tasks = isRecord(p.tasks) ? p.tasks : {};
    const done = Array.isArray(p.done) ? p.done : [];
    for (const l of LESSONS) {
      const s = step[l.id];
      if (typeof s === 'number' && Number.isInteger(s) && s >= 0) empty.step[l.id] = Math.min(s, l.steps.length);
      l.steps.forEach((_, i) => {
        if (tasks[taskKey(l.id, i)] === true) empty.tasks[taskKey(l.id, i)] = true;
      });
      if (done.includes(l.id)) empty.done.push(l.id);
      if (p.active === l.id) empty.active = l.id;
    }
  } catch {
    /* start fresh */
  }
  return empty;
}

export const useLearn = create<LearnStore>((set) => ({
  ...parseProgress(localStorage.getItem(KEY)),
  open: (lesson) => set({ active: lesson }),
  restart: (lesson) =>
    set((s) => ({
      active: lesson,
      step: { ...s.step, [lesson]: 0 },
      tasks: Object.fromEntries(Object.entries(s.tasks).filter(([k]) => !k.startsWith(`${lesson}:`))),
    })),
  goTo: (lesson, step) => set((s) => ({ step: { ...s.step, [lesson]: step } })),
  completeTask: (key) => set((s) => ({ tasks: { ...s.tasks, [key]: true } })),
  finish: (lesson) => set((s) => ({ active: null, done: s.done.includes(lesson) ? s.done : [...s.done, lesson] })),
  close: () => set({ active: null }),
}));

useLearn.subscribe(({ active, step, tasks, done }) => {
  localStorage.setItem(KEY, JSON.stringify({ active, step, tasks, done }));
});
