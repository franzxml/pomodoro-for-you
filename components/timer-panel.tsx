import { product } from "../lib/product";
import {
  Coffee, Pause, Play, RotateCcw, SkipForward, Target, Timer, Umbrella,
} from "lucide-react";
import {
  CYCLE_LENGTH, MODES, formatTime, remainingTime, type Action, type Mode, type Snapshot,
} from "../lib/model";

const icons = { focus: Target, short: Coffee, long: Umbrella };

export function TimerPanel({ snapshot, now, ready, dispatch }: {
  snapshot: Snapshot;
  now: number;
  ready: boolean;
  dispatch: (action: Action) => void;
}) {
  const { timer, completedInCycle } = snapshot;
  const remaining = remainingTime(timer, now);
  const total = MODES[timer.mode].duration;
  const ratio = remaining / total;
  const { generation } = timer;
  const running = timer.phase === "running";
  const control = running ? "Jeda" : timer.phase === "paused" ? "Lanjutkan" : "Mulai";
  const session = Math.min(completedInCycle + 1, CYCLE_LENGTH);

  return (
    <section className="panel timer-panel" id="timer" aria-label="Timer Pomodoro" tabIndex={-1}>
      <div className="mode-picker" role="group" aria-label="Mode timer">
        {(Object.keys(MODES) as Mode[]).map((mode) => {
          const Icon = icons[mode];
          return (
            <button
              key={mode}
              type="button"
              className="mode-button"
              aria-pressed={timer.mode === mode}
              disabled={!ready}
              onClick={() => dispatch({ type: "mode", mode, generation })}
            >
              <Icon aria-hidden="true" />
              <span>{MODES[mode].label}</span>
            </button>
          );
        })}
      </div>

      <div className="dial">
        <svg viewBox="0 0 500 500" className="dial-ring" aria-hidden="true">
          <defs>
            <linearGradient id="timer-blue" x1="67%" y1="0%" x2="50%" y2="100%">
              <stop offset="12%" stopColor="#bed7fa" />
              <stop offset="49%" stopColor="#b4d2fc" />
              <stop offset="56%" stopColor="#0066ff" />
              <stop offset="100%" stopColor="#006af8" />
            </linearGradient>
          </defs>
          <circle cx="250" cy="250" r="238" className="dial-track" />
          <circle
            cx="250" cy="250" r="238" pathLength="100"
            className="dial-progress"
            stroke={timer.phase === "ready" ? "url(#timer-blue)" : "#0068ff"}
            strokeDasharray={`${100 * ratio} 100`}
            opacity={ratio > 0 ? 1 : 0}
            transform="rotate(-90 250 250)"
          />
        </svg>
        <div className="dial-content">
          {product.logo ? (
            <img className="dial-logo" src={product.logo} alt="" width={150} height={150} />
          ) : (
            <Timer className="dial-logo" aria-hidden="true" size={150} />
          )}
          <span className="mode-label" aria-live="polite">{MODES[timer.mode].session}</span>
          <div
            className="time"
            role="timer"
            aria-label={`Waktu tersisa ${formatTime(remaining)}`}
          >
            {formatTime(remaining)}
          </div>
          <p className="cycle-label">Pomodoro {session} dari {CYCLE_LENGTH}</p>
          <div className="cycle-dots" role="img" aria-label={`${completedInCycle} sesi selesai dalam siklus ini`}>
            {Array.from({ length: CYCLE_LENGTH }, (_, index) => (
              <span
                key={index}
                data-complete={index < completedInCycle}
                data-current={timer.mode === "focus" && index === completedInCycle}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="timer-controls">
        <button
          type="button"
          className="timer-secondary"
          aria-label="Reset timer"
          title="Reset timer"
          disabled={!ready}
          onClick={() => dispatch({ type: "reset", generation })}
        >
          <RotateCcw aria-hidden="true" />
        </button>
        <button
          type="button"
          className="timer-primary"
          disabled={!ready}
          onClick={() => dispatch({ type: running ? "pause" : "start", generation })}
        >
          {running ? <Pause aria-hidden="true" fill="currentColor" /> : <Play aria-hidden="true" fill="currentColor" />}
          {control}
        </button>
        <button
          type="button"
          className="timer-secondary"
          aria-label="Lewati sesi"
          title="Lewati sesi"
          disabled={!ready}
          onClick={() => dispatch({ type: "skip", generation })}
        >
          <SkipForward aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
