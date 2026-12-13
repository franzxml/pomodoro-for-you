"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { browserStorage } from "./browser-storage";
import { initialSnapshot, type Action, type Snapshot } from "./model";

type Status = "loading" | "stored" | "temporary";
export type ResetAttempt = never;
type ResetResult = { ok: true } | { ok: false; message: string; retry?: ResetAttempt };

export function usePomodoro() {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [now, setNow] = useState(0);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>("loading");
  const dispatchRef = useRef<((action: Action, resetRevision?: number) => Promise<boolean>) | null>(null);
  const resetRef = useRef<(() => Promise<ResetResult>) | null>(null);
  const resetRevision = snapshot.resetRevision ?? 0;
  const dispatch = useCallback((action: Action) => dispatchRef.current?.(action, resetRevision), [resetRevision]);
  const resetData = useCallback(async (_attempt?: ResetAttempt): Promise<ResetResult> => (
    await resetRef.current?.() ?? { ok: false, message: "Tunggu hingga dashboard selesai dimuat." }
  ), []);

  useEffect(() => {
    let disposed = false;
    let rendered = -1;
    const channel = typeof BroadcastChannel === "undefined"
      ? undefined : new BroadcastChannel("pomodoro-for-you-state");

    function show(next: Snapshot, broadcast = false) {
      if (disposed || next.revision <= rendered) return;
      const changed = rendered >= 0;
      rendered = next.revision;
      setSnapshot(next);
      setNow(Date.now());
      setReady(true);
      setStatus(browserStorage.isPersistent() ? "stored" : "temporary");
      if (changed && broadcast && browserStorage.isPersistent()) channel?.postMessage("updated");
    }

    function failed() {
      if (!disposed) setStatus("temporary");
    }

    dispatchRef.current = async (action, observedResetRevision) => {
      try {
        const next = await browserStorage.dispatch(action, observedResetRevision);
        show(next, true);
        return observedResetRevision === undefined || observedResetRevision === (next.resetRevision ?? 0);
      } catch {
        failed();
        return false;
      }
    };

    resetRef.current = async () => {
      try {
        show(await browserStorage.reset(), true);
        return { ok: true };
      } catch {
        failed();
        return { ok: false, message: "Reset data belum bisa disimpan. Coba lagi." };
      }
    };

    function refresh() {
      void dispatchRef.current?.({ type: "tick" });
    }

    function visible() {
      if (document.visibilityState === "visible") refresh();
    }

    if (channel) channel.onmessage = () => void browserStorage.read().then((value) => show(value)).catch(failed);
    refresh();
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", refresh);

    return () => {
      disposed = true;
      channel?.close();
      dispatchRef.current = null;
      resetRef.current = null;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const deadline = snapshot.timer.phase === "running" ? snapshot.timer.endsAt : null;
  useEffect(() => {
    const interval = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (deadline !== null && time >= deadline) void dispatch({ type: "tick" });
    }, deadline === null ? 30_000 : 200);
    return () => clearInterval(interval);
  }, [deadline, dispatch]);

  return { snapshot, now, ready, status, dispatch, resetData };
}
