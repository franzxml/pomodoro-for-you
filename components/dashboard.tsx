"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarCheck, CalendarDays, ChevronDown, Clock3, Flame, ListTodo, Pencil, Pin, Plus,
  SquareCheck, Target, Timer, Trash2, X,
} from "lucide-react";
import {
  MAX_TASK_TITLE, dailyStats, dateFromKey, dateKey, type Action, type Task,
} from "../lib/model";
import { usePomodoro, type ResetAttempt } from "../lib/use-pomodoro";
import { product } from "../lib/product";
import { TimerPanel } from "./timer-panel";

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

type Dialog = { kind: "add" } | { kind: "edit"; task: Task } | { kind: "focus" };

export function Dashboard() {
  const { snapshot, now, ready, status, dispatch, resetData } = usePomodoro();
  const resetRevision = snapshot.resetRevision ?? 0;
  const [selectedDate, setSelectedDate] = useState<{ value: string; resetRevision: number } | null>(null);
  const [openTask, setOpenTask] = useState<{ dialog: Dialog; resetRevision: number } | null>(null);
  const [showReset, setShowReset] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const today = ready ? dateKey(now) : "";
  const date = selectedDate?.resetRevision === resetRevision ? selectedDate.value : today;
  const dialog = openTask?.resetRevision === resetRevision ? openTask.dialog : null;
  const stats = ready ? dailyStats(snapshot, date, now) : { completed: 0, minutes: 0, streak: 0 };
  const active = snapshot.tasks.find((task) => task.id === snapshot.activeTaskId);

  function openTaskDialog(dialog: Dialog) {
    setOpenTask({ dialog, resetRevision });
  }

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const syncNotice = product.status[status];

  return (
    <div className="app-shell">
      <main className="workspace">
        <h1 className="sr-only">{product.name}</h1>

        <div className="dashboard-grid">
          <TimerPanel {...{ snapshot, now, ready, dispatch }} />

          <div className="details">
            <section className="panel overview" id="statistik" aria-labelledby="stats-heading" tabIndex={-1}>
              <div className="section-head">
                <h2 id="stats-heading"><CalendarCheck aria-hidden="true" />{date === today ? "Sesi hari ini" : "Statistik harian"}</h2>
                <label className="date-filter">
                  <CalendarDays aria-hidden="true" />
                  <span aria-hidden="true">{date ? dateFormatter.format(dateFromKey(date)) : "Hari ini"}</span>
                  <ChevronDown aria-hidden="true" />
                  <input
                    type="date"
                    aria-label="Tanggal statistik"
                    disabled={!ready}
                    value={date}
                    max={today}
                    onClick={(event) => {
                      try {
                        event.currentTarget.showPicker?.();
                      } catch {
                        // Browsers with their own native picker can handle the click.
                      }
                    }}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSelectedDate(value && value <= today ? { value, resetRevision } : null);
                    }}
                  />
                </label>
              </div>

              <div className="metrics">
                <Metric icon={Timer} value={stats.completed} label="Sesi fokus" />
                <Metric icon={Clock3} value={stats.minutes} unit="m" label="Waktu fokus" />
                <Metric icon={Flame} value={stats.streak} unit="hari" label="Streak" />
              </div>
            </section>

            <section className="panel focus-card" aria-labelledby="focus-heading">
              <div className="section-head">
                <h2 id="focus-heading"><Target aria-hidden="true" />Fokus saat ini</h2>
              </div>
              <button
                type="button"
                className="focus-task"
                disabled={!ready}
                aria-label={active ? `Ganti tugas fokus: ${active.title}` : "Pilih tugas fokus"}
                onClick={() => openTaskDialog({ kind: "focus" })}
              >
                <SquareCheck aria-hidden="true" />
                <span>{active?.title ?? "Pilih tugas untuk fokus"}</span>
                <Pencil aria-hidden="true" />
              </button>
            </section>

            <section className="panel tasks-card" id="tugas" aria-labelledby="tasks-heading" tabIndex={-1}>
              <div className="section-head">
                <h2 id="tasks-heading"><ListTodo aria-hidden="true" />Daftar tugas</h2>
                <button className="text-button" type="button" disabled={!ready} onClick={() => openTaskDialog({ kind: "add" })}>
                  <Plus aria-hidden="true" /> Tambah tugas
                </button>
              </div>
              {snapshot.tasks.length > 0 ? (
                <ul className="task-list">
                  {snapshot.tasks.map((task) => (
                    <li key={task.id} className="task-row">
                      <label className="task-label" data-completed={task.completed}>
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={(event) => void dispatch({ type: "complete", id: task.id, completed: event.target.checked })}
                        />
                        <span>{task.title}</span>
                      </label>
                      <div className="task-actions">
                        <button type="button" aria-label={`Edit tugas: ${task.title}`} title="Edit tugas" onClick={() => openTaskDialog({ kind: "edit", task })}>
                          <Pencil aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="pin-button"
                          aria-pressed={task.id === snapshot.activeTaskId}
                          aria-label={`Sematkan tugas: ${task.title}`}
                          title={task.id === snapshot.activeTaskId ? "Lepas sematan" : "Sematkan tugas"}
                          disabled={task.completed}
                          onClick={() => void dispatch({ type: "pin", id: task.id === snapshot.activeTaskId ? null : task.id })}
                        >
                          <Pin aria-hidden="true" fill={task.id === snapshot.activeTaskId ? "currentColor" : "none"} />
                        </button>
                        <button type="button" aria-label={`Hapus tugas: ${task.title}`} title="Hapus tugas" onClick={() => void dispatch({ type: "delete", id: task.id })}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty-tasks">{ready ? "Belum ada tugas." : "Memuat tugas…"}</p>
              )}
            </section>

            <div className="data-actions">
              <div>
                <p className="sync-notice" role="status">{syncNotice}</p>
                <p className="sync-notice" role="status">{resetNotice}</p>
              </div>
              <button
                type="button"
                className="text-button reset-link"
                disabled={!ready}
                onClick={() => {
                  setResetNotice("");
                  setShowReset(true);
                }}
              >
                Reset data
              </button>
            </div>
          </div>
        </div>
      </main>

      {dialog && (
        <TaskDialog
          dialog={dialog}
          tasks={snapshot.tasks}
          activeId={snapshot.activeTaskId}
          close={() => setOpenTask(null)}
          dispatch={dispatch}
        />
      )}
      {showReset && (
        <ResetDialog
          resetData={resetData}
          close={() => setShowReset(false)}
          onReset={() => setResetNotice(product.resetSuccess)}
        />
      )}
    </div>
  );
}

function ResetDialog({ resetData, close, onReset }: {
  resetData: ReturnType<typeof usePomodoro>["resetData"];
  close: () => void;
  onReset: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const retry = useRef<ResetAttempt>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = ref.current;
    if (element && !element.open) element.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError("");
    const result = await resetData(retry.current);
    if (result.ok) {
      onReset();
      ref.current?.close();
      return;
    }

    retry.current = result.retry;
    setError(result.message);
    setPending(false);
  }

  return (
    <dialog
      ref={ref}
      className="task-dialog"
      aria-labelledby="reset-heading"
      aria-describedby="reset-description"
      onClose={close}
      onCancel={(event) => { if (pending) event.preventDefault(); }}
    >
      <div className="dialog-heading">
        <h2 id="reset-heading">{product.resetHeading}</h2>
      </div>
      <p id="reset-description" className="reset-description">
        {product.resetDescription}
      </p>
      <form onSubmit={submit}>
        {error && <p className="reset-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="dialog-cancel" autoFocus disabled={pending} onClick={() => ref.current?.close()}>
            Batal
          </button>
          <button type="submit" className="dialog-submit reset-submit" disabled={pending}>
            {pending ? "Mereset…" : "Reset semua data"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Metric({ icon: Icon, value, unit, label }: {
  icon: typeof Clock3;
  value: number;
  unit?: string;
  label: string;
}) {
  return (
    <div className="metric">
      <span className="metric-icon"><Icon aria-hidden="true" /></span>
      <div>
        <p className="metric-value">{value}{unit && <span> {unit}</span>}</p>
        <p className="metric-label">{label}</p>
      </div>
    </div>
  );
}

function TaskDialog({ dialog, tasks, activeId, close, dispatch }: {
  dialog: Dialog;
  tasks: Task[];
  activeId: string | null;
  close: () => void;
  dispatch: (action: Action) => Promise<boolean> | undefined;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(dialog.kind === "edit" ? dialog.task.title : "");
  const [selected, setSelected] = useState(activeId ?? "");
  const [pending, setPending] = useState(false);
  const heading = { add: "Tambah tugas", edit: "Edit tugas", focus: "Pilih tugas fokus" }[dialog.kind];

  useEffect(() => {
    const element = ref.current;
    if (element && !element.open) element.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (dialog.kind !== "focus" && !title.trim())) return;

    let action: Action;
    switch (dialog.kind) {
      case "focus":
        action = { type: "pin", id: selected || null };
        break;
      case "edit":
        action = { type: "edit", id: dialog.task.id, title };
        break;
      case "add":
        action = { type: "add", id: crypto.randomUUID(), title };
        break;
    }

    setPending(true);
    if (await dispatch(action)) ref.current?.close();
    else setPending(false);
  }

  return (
    <dialog ref={ref} className="task-dialog" aria-labelledby="dialog-heading" onClose={close}>
      <div className="dialog-heading">
        <h2 id="dialog-heading">{heading}</h2>
        <button type="button" className="icon-button" aria-label="Tutup" onClick={() => ref.current?.close()}>
          <X aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={submit}>
        {dialog.kind === "focus" ? (
          <fieldset className="focus-options">
            <legend className="sr-only">Tugas untuk sesi fokus</legend>
            <label>
              <input type="radio" name="focus" checked={selected === ""} onChange={() => setSelected("")} />
              Tanpa tugas
            </label>
            {tasks.filter((task) => !task.completed).map((task) => (
              <label key={task.id}>
                <input type="radio" name="focus" checked={selected === task.id} onChange={() => setSelected(task.id)} />
                <span>{task.title}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <label className="dialog-field">
            Nama tugas
            <input
              autoFocus
              required
              maxLength={MAX_TASK_TITLE}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        )}
        <div className="dialog-actions">
          <button type="button" className="dialog-cancel" onClick={() => ref.current?.close()}>Batal</button>
          <button type="submit" className="dialog-submit" disabled={pending || (dialog.kind !== "focus" && !title.trim())}>Simpan</button>
        </div>
      </form>
    </dialog>
  );
}
