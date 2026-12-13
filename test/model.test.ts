import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyAction, dailyStats, dateKey, initialSnapshot, MODES, remainingTime, resetSnapshot, snapshotSchema,
  type Action, type Snapshot,
} from "../lib/model";

const morning = new Date(2026, 10, 20, 9).getTime();
const firstId = "d4a973d7-249f-45a8-8f3e-8fc3ebf15ec2";
const secondId = "94bdfb57-1dfa-46eb-88e8-21afca726d3b";

function timerAction(state: Snapshot, type: "start" | "pause" | "reset" | "skip", now: number) {
  return applyAction(state, { type, generation: state.timer.generation }, now);
}

function tick(state: Snapshot, now: number) {
  return applyAction(state, { type: "tick" }, now);
}

test("focus starts at 25 minutes, pauses, resumes, and resets with actual focus time", () => {
  let state = initialSnapshot();
  assert.equal(remainingTime(state.timer, morning), MODES.focus.duration);
  state = timerAction(state, "start", morning);
  state = timerAction(state, "pause", morning + 3 * 60_000);
  assert.equal(remainingTime(state.timer, morning + 10 * 60_000), 22 * 60_000);
  state = timerAction(state, "start", morning + 10 * 60_000);
  assert.equal(remainingTime(state.timer, morning + 12 * 60_000), 20 * 60_000);
  state = timerAction(state, "reset", morning + 12 * 60_000);
  assert.equal(remainingTime(state.timer, morning + 12 * 60_000), MODES.focus.duration);
  assert.deepEqual(dailyStats(state, dateKey(morning), morning), { completed: 0, minutes: 5, streak: 0 });
});

test("four finished focus sessions unlock long break and skipping focus keeps its slot", () => {
  let now = morning;
  let state = timerAction(initialSnapshot(), "start", now);
  now += 2 * 60_000;
  state = timerAction(state, "skip", now);
  assert.equal(state.timer.mode, "short");
  assert.equal(state.completedInCycle, 0);
  assert.deepEqual(dailyStats(state, dateKey(now), now), { completed: 0, minutes: 2, streak: 0 });
  state = timerAction(state, "skip", now);

  for (let cycle = 1; cycle <= 4; cycle++) {
    state = timerAction(state, "start", now);
    now += MODES.focus.duration;
    state = tick(state, now);
    assert.equal(state.completedInCycle, cycle);
    assert.equal(state.timer.mode, cycle === 4 ? "long" : "short");
    assert.equal(state.timer.phase, "ready");

    state = timerAction(state, "start", now);
    now += cycle === 4 ? MODES.long.duration : MODES.short.duration;
    state = tick(state, now);
    assert.equal(state.timer.mode, "focus");
  }

  assert.equal(state.completedInCycle, 0);
  assert.deepEqual(dailyStats(state, dateKey(now), now), { completed: 4, minutes: 102, streak: 1 });
  assert.equal(snapshotSchema.safeParse(state).success, true);
});

test("rehydrating an expired run records the deadline once and discards stale control clicks", () => {
  const started = timerAction(initialSnapshot(), "start", morning);
  const restored = snapshotSchema.parse(JSON.parse(JSON.stringify(started)));
  const staleClick: Action = { type: "skip", generation: started.timer.generation };
  const finished = applyAction(restored, staleClick, morning + 3_600_000);

  assert.equal(finished.timer.mode, "short");
  assert.equal(finished.timer.phase, "ready");
  assert.equal(tick(finished, morning + 3_600_000), finished);
  assert.deepEqual(dailyStats(finished, dateKey(morning), morning), { completed: 1, minutes: 25, streak: 1 });
});

test("splits duration across local midnight and evaluates streak on the selected date", () => {
  const late = new Date(2026, 10, 20, 23, 50).getTime();
  const yesterday = dateKey(late);
  const end = late + MODES.focus.duration;
  const today = dateKey(end);
  const state = tick(timerAction(initialSnapshot(), "start", late), end);
  assert.deepEqual(dailyStats(state, yesterday, end), { completed: 0, minutes: 10, streak: 0 });
  assert.deepEqual(dailyStats(state, today, end), { completed: 1, minutes: 15, streak: 1 });

  const tomorrow = new Date(2026, 10, 22, 9).getTime();
  const next = tick(timerAction(timerAction(state, "skip", tomorrow), "start", tomorrow), tomorrow + MODES.focus.duration);
  assert.equal(dailyStats(next, dateKey(tomorrow), tomorrow).streak, 2);
  assert.equal(dailyStats(next, today, tomorrow).streak, 1);
  assert.equal(dailyStats(next, dateKey(new Date(2026, 10, 23).getTime()), tomorrow).streak, 0);
});

test("focus keeps its original attribution and task completion clears the active task", () => {
  let state = initialSnapshot();
  state = applyAction(state, { type: "add", id: firstId, title: "  Laporan  " }, morning);
  state = applyAction(state, { type: "add", id: secondId, title: "Dokumentasi" }, morning);
  state = applyAction(state, { type: "pin", id: firstId }, morning);
  state = timerAction(state, "start", morning);
  state = applyAction(state, { type: "pin", id: secondId }, morning + 1_000);
  const end = morning + MODES.focus.duration;
  state = tick(state, end);

  assert.equal(state.tasks[0].title, "Laporan");
  assert.equal(state.tasks[0].completed, false);
  assert.equal(state.activeTaskId, secondId);
  assert.equal(state.days[dateKey(end)].focusByTask[firstId], MODES.focus.duration);
  state = applyAction(state, { type: "complete", id: secondId, completed: true }, end);
  assert.equal(state.activeTaskId, null);
  assert.equal(applyAction(state, { type: "pin", id: secondId }, end), state);

  state = applyAction(state, { type: "edit", id: firstId, title: "Laporan NLP" }, end);
  assert.equal(state.tasks[0].title, "Laporan NLP");
  state = applyAction(state, { type: "delete", id: firstId }, end);
  assert.deepEqual(state.tasks.map(({ id }) => id), [secondId]);
  assert.equal(state.days[dateKey(end)].focusByTask[firstId], MODES.focus.duration);
});

test("resetting progress clears tasks, history, and a running session in the same snapshot", () => {
  const base = applyAction(initialSnapshot(), { type: "add", id: firstId, title: "Laporan" }, morning);
  const pinned = applyAction(base, { type: "pin", id: firstId }, morning);
  const end = morning + MODES.focus.duration;
  const complete = tick(timerAction(pinned, "start", morning), end);
  const running = timerAction(timerAction(complete, "skip", end), "start", end);
  const reset = resetSnapshot(running);

  assert.deepEqual(reset, {
    ...initialSnapshot(),
    revision: running.revision + 1,
    resetRevision: running.revision + 1,
    timer: { mode: "focus", phase: "ready", generation: running.timer.generation + 1 },
  });
  assert.equal(snapshotSchema.parse(reset).resetRevision, reset.revision);
  assert.equal(snapshotSchema.safeParse({ ...reset, resetRevision: reset.revision + 1 }).success, false);
  assert.equal(tick(reset, end + MODES.focus.duration), reset);
});
