import { z } from "zod";

export const MODES = {
  focus: { label: "Fokus", session: "Sesi Fokus", duration: 25 * 60_000 },
  short: { label: "Istirahat Pendek", session: "Istirahat Pendek", duration: 5 * 60_000 },
  long: { label: "Istirahat Panjang", session: "Istirahat Panjang", duration: 15 * 60_000 },
} as const;

export const CYCLE_LENGTH = 4;
export const MAX_TASK_TITLE = 200;

const milliseconds = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const timerBase = {
  mode: z.enum(["focus", "short", "long"]),
  generation: milliseconds,
};
const timerSchema = z.discriminatedUnion("phase", [
  z.object({ ...timerBase, phase: z.literal("ready") }),
  z.object({
    ...timerBase,
    phase: z.literal("paused"),
    remainingMs: milliseconds,
    taskId: z.uuid().nullable(),
  }),
  z.object({
    ...timerBase,
    phase: z.literal("running"),
    startedAt: milliseconds,
    endsAt: milliseconds,
    taskId: z.uuid().nullable(),
  }),
]).refine((timer) => {
  const duration = MODES[timer.mode].duration;
  if (timer.phase === "paused") return timer.remainingMs > 0 && timer.remainingMs <= duration;
  if (timer.phase === "running") {
    const segment = timer.endsAt - timer.startedAt;
    return segment > 0 && segment <= duration && timer.endsAt <= 8_640_000_000_000_000;
  }
  return true;
});

const taskSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(MAX_TASK_TITLE),
  completed: z.boolean(),
  createdAt: milliseconds,
});

const daySchema = z.object({
  focusMs: milliseconds,
  completed: milliseconds,
  focusByTask: z.record(z.uuid(), milliseconds),
});

export const snapshotSchema = z.object({
  version: z.literal(1),
  revision: milliseconds,
  resetRevision: milliseconds.optional(),
  timer: timerSchema,
  completedInCycle: z.number().int().min(0).max(CYCLE_LENGTH),
  tasks: z.array(taskSchema),
  activeTaskId: z.uuid().nullable(),
  days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), daySchema),
}).refine(({ revision, resetRevision = 0 }) => resetRevision <= revision);

export type Snapshot = z.infer<typeof snapshotSchema>;
export type Timer = Snapshot["timer"];
export type Mode = Timer["mode"];
export type Task = Snapshot["tasks"][number];
type Day = z.infer<typeof daySchema>;

type TimerAction = { generation: number } & (
  | { type: "start" | "pause" | "reset" | "skip" }
  | { type: "mode"; mode: Mode }
);

export type Action = TimerAction
  | { type: "tick" }
  | { type: "add"; id: string; title: string }
  | { type: "edit"; id: string; title: string }
  | { type: "complete"; id: string; completed: boolean }
  | { type: "delete"; id: string }
  | { type: "pin"; id: string | null };

export function initialSnapshot(): Snapshot {
  return {
    version: 1,
    revision: 0,
    timer: { mode: "focus", phase: "ready", generation: 0 },
    completedInCycle: 0,
    tasks: [],
    activeTaskId: null,
    days: {},
  };
}

export function resetSnapshot(previous: Snapshot): Snapshot {
  const fresh = initialSnapshot();
  const revision = previous.revision + 1;
  const generation = previous.timer.generation + 1;
  return {
    ...fresh,
    revision,
    resetRevision: revision,
    timer: { ...fresh.timer, generation: Number.isSafeInteger(generation) ? generation : 0 },
  };
}

export function dateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}

export function remainingTime(timer: Timer, now: number): number {
  if (timer.phase === "ready") return MODES[timer.mode].duration;
  if (timer.phase === "paused") return timer.remainingMs;
  return Math.max(0, Math.min(MODES[timer.mode].duration, timer.endsAt - now));
}

function emptyDay(): Day {
  return { focusMs: 0, completed: 0, focusByTask: {} };
}

function nextMidnight(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(24, 0, 0, 0);
  return date.getTime();
}

function recordFocus(state: Snapshot, now: number, completed = false): Snapshot {
  const { timer } = state;
  if (timer.mode !== "focus" || timer.phase !== "running") return state;

  const days = { ...state.days };
  const end = Math.min(now, timer.endsAt);
  let start = timer.startedAt;

  while (start < end) {
    const key = dateKey(start);
    const segmentEnd = Math.min(end, nextMidnight(start));
    const duration = segmentEnd - start;
    const day = days[key] ?? emptyDay();
    const focusByTask = timer.taskId
      ? { ...day.focusByTask, [timer.taskId]: (day.focusByTask[timer.taskId] ?? 0) + duration }
      : day.focusByTask;
    days[key] = { ...day, focusMs: day.focusMs + duration, focusByTask };
    start = segmentEnd;
  }

  if (completed) {
    const key = dateKey(end);
    const day = days[key] ?? emptyDay();
    days[key] = { ...day, completed: day.completed + 1 };
  }

  return { ...state, days };
}

function prepare(state: Snapshot, mode: Mode, completedInCycle = state.completedInCycle): Snapshot {
  return {
    ...state,
    completedInCycle,
    timer: { mode, phase: "ready", generation: state.timer.generation + 1 },
  };
}

function advance(state: Snapshot, now: number, completed: boolean): Snapshot {
  const recorded = recordFocus(state, now, completed);

  if (state.timer.mode === "long") return prepare(recorded, "focus", 0);
  if (state.timer.mode === "short") return prepare(recorded, "focus");

  const count = state.completedInCycle + Number(completed);
  return prepare(recorded, count === CYCLE_LENGTH ? "long" : "short", count);
}

function changeTimer(state: Snapshot, action: TimerAction, now: number): Snapshot {
  const { timer } = state;
  if (action.generation !== timer.generation) return state;

  switch (action.type) {
    case "start": {
      if (timer.phase === "running") return state;
      const taskId = timer.phase === "paused"
        ? timer.taskId
        : timer.mode === "focus" ? state.activeTaskId : null;
      return {
        ...state,
        timer: {
          mode: timer.mode,
          generation: timer.generation,
          phase: "running",
          startedAt: now,
          endsAt: now + remainingTime(timer, now),
          taskId,
        },
      };
    }
    case "pause": {
      if (timer.phase !== "running") return state;
      return {
        ...recordFocus(state, now),
        timer: {
          mode: timer.mode,
          generation: timer.generation,
          phase: "paused",
          remainingMs: remainingTime(timer, now),
          taskId: timer.taskId,
        },
      };
    }
    case "reset":
      return prepare(recordFocus(state, now), timer.mode);
    case "skip":
      return advance(state, now, false);
    case "mode": {
      if (action.mode === timer.mode) return state;
      const count = state.completedInCycle === CYCLE_LENGTH ? 0 : state.completedInCycle;
      return prepare(recordFocus(state, now), action.mode, count);
    }
  }
}

function update(state: Snapshot, action: Action, now: number): Snapshot {
  switch (action.type) {
    case "tick":
      return state;
    case "start":
    case "pause":
    case "reset":
    case "skip":
    case "mode":
      return changeTimer(state, action, now);
    case "add": {
      const title = action.title.trim();
      if (!title || title.length > MAX_TASK_TITLE || state.tasks.some((task) => task.id === action.id)) return state;
      const task = { id: action.id, title, completed: false, createdAt: now };
      return { ...state, tasks: [...state.tasks, task] };
    }
    case "edit": {
      const title = action.title.trim();
      if (!title || title.length > MAX_TASK_TITLE) return state;
      const task = state.tasks.find((item) => item.id === action.id);
      if (!task || task.title === title) return state;
      return { ...state, tasks: state.tasks.map((item) => item === task ? { ...task, title } : item) };
    }
    case "complete": {
      const task = state.tasks.find((item) => item.id === action.id);
      const { completed } = action;
      if (!task || task.completed === completed) return state;
      return {
        ...state,
        tasks: state.tasks.map((item) => item === task ? { ...task, completed } : item),
        activeTaskId: completed && state.activeTaskId === task.id ? null : state.activeTaskId,
      };
    }
    case "delete": {
      const tasks = state.tasks.filter((task) => task.id !== action.id);
      if (tasks.length === state.tasks.length) return state;
      const activeTaskId = state.activeTaskId === action.id ? null : state.activeTaskId;
      return { ...state, tasks, activeTaskId };
    }
    case "pin":
      if (action.id === state.activeTaskId) return state;
      if (action.id && !state.tasks.some((task) => task.id === action.id && !task.completed)) return state;
      return { ...state, activeTaskId: action.id };
  }
}

export function applyAction(state: Snapshot, action: Action, now: number): Snapshot {
  const { timer } = state;
  const current = timer.phase === "running" && timer.endsAt <= now
    ? advance(state, timer.endsAt, true)
    : state;
  const next = update(current, action, now);
  return next === state ? state : { ...next, revision: state.revision + 1 };
}

export function dailyStats(state: Snapshot, date: string, now: number) {
  const { timer, days } = state;
  const day = days[date] ?? emptyDay();
  const cursor = dateFromKey(date);
  const startOfDay = cursor.setHours(0, 0, 0, 0);
  const activeMs = timer.mode === "focus" && timer.phase === "running"
    ? Math.max(0, Math.min(now, timer.endsAt, nextMidnight(startOfDay)) - Math.max(startOfDay, timer.startedAt))
    : 0;
  let streak = 0;

  while (days[dateKey(cursor.getTime())]?.completed > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { completed: day.completed, minutes: Math.floor((day.focusMs + activeMs) / 60_000), streak };
}

export function formatTime(remaining: number): string {
  const seconds = Math.ceil(remaining / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
