import { openDB, type DBSchema } from "idb";
import { applyAction, initialSnapshot, resetSnapshot, snapshotSchema, type Action, type Snapshot } from "./model";

interface Database extends DBSchema {
  state: { key: "snapshot"; value: Snapshot };
}

let database: ReturnType<typeof openDB<Database>> | undefined;
let memory = initialSnapshot();
let persistent = true;

async function update(change: (current: Snapshot) => Snapshot) {
  if (persistent) {
    database ??= openDB<Database>("pomodoro-for-you", 1, {
      upgrade(db) { db.createObjectStore("state"); },
    });
    const db = await database.catch(() => {
      persistent = false;
      return undefined;
    });
    if (db) {
      const tx = db.transaction("state", "readwrite");
      const parsed = snapshotSchema.safeParse(await tx.store.get("snapshot"));
      const current = parsed.success ? parsed.data : initialSnapshot();
      const next = change(current);
      if (next !== current || !parsed.success) await tx.store.put(next, "snapshot");
      await tx.done;
      return next;
    }
  }
  memory = change(memory);
  return memory;
}

export const browserStorage = {
  isPersistent: () => persistent,
  read: () => update((current) => current),
  dispatch: (action: Action, observedResetRevision?: number) => update((current) => (
    observedResetRevision === undefined || observedResetRevision === (current.resetRevision ?? 0)
      ? applyAction(current, action, Date.now()) : current
  )),
  reset: () => update(resetSnapshot),
};
