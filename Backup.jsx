import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { dayOf, worthKeeping } from "./model";

// Automatic copies of the data, in a folder picked on the phone. Android
// writes them (Backup.java); this decides when: soon after the app opens, as
// it is put away if anything changed, and before everything is replaced.
const native = window.AlignNative,
  able = !!native?.backupCopy,
  heard = new Set();
let state = {};
try {
  if (able) state = JSON.parse(native.backupState());
} catch {}
if (able)
  window.receiveBackup = (next) => {
    state = next;
    heard.forEach((f) => f());
  };
const listen = (f) => (heard.add(f), () => heard.delete(f)),
  useBackup = () => useSyncExternalStore(listen, () => state);

// Whether there was a folder to copy to and something to copy.
function copy(db, seal = false) {
  if (!able || !state.folder || !worthKeeping(db)) return false;
  native.backupCopy(JSON.stringify(db), dayOf(), seal);
  return true;
}
// Before a restore or an erase: what is there now gets a file of its own.
export const seal = (db) => copy(db, true);

export function useAutoBackup(db) {
  const { folder, failed } = useBackup(),
    copied = useRef(null),
    first = useRef(true),
    // Always the newest data; a failed copy is tried again.
    run = useRef();
  run.current = () => {
    if (db === copied.current && !state.failed) return;
    if (copy(db)) copied.current = db;
  };
  useEffect(() => {
    if (!able || !folder) return;
    const away = () => document.hidden && run.current();
    // At launch it waits for the app to settle; a folder just picked gets
    // its first copy at once.
    copied.current = null;
    const id = setTimeout(() => run.current(), first.current ? 4000 : 0);
    document.addEventListener("visibilitychange", away);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", away);
    };
  }, [folder]);
  // A tap whose result lands just after the app was put away.
  useEffect(() => {
    if (document.hidden && !first.current) run.current();
  }, [db]);
  useEffect(() => {
    first.current = false;
  }, []);
  return !!folder && !!failed;
}

const when = (at) => {
  const d = new Date(at),
    time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString()
    ? "today at " + time
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
        " at " +
        time;
};

export function AutoBackup() {
  const { folder, at, failed } = useBackup();
  if (!able) return null;
  if (!folder)
    return (
      <>
        <p>
          Pick a folder once and ALIGN keeps a copy there each day you use it,
          for the last 14 days. Pick one that another app syncs, and the copies
          leave the phone too. They are not encrypted.
        </p>
        <button
          className="primary backup-start"
          onClick={() => native.backupFolder()}
        >
          Back up automatically
        </button>
      </>
    );
  return (
    <div className={failed ? "backup failed" : "backup"}>
      <b>{failed ? "Backup is not working" : "Backing up by itself"}</b>
      <p>
        {failed
          ? `The last copy to “${folder}” could not be saved. The folder may have been moved or deleted. Pick it again.`
          : `To “${folder}”, one file a day.`}{" "}
        {at ? "Last copy " + when(at) + "." : ""}
      </p>
      <div className="row">
        <button onClick={() => native.backupFolder()}>
          {failed ? "Pick a folder" : "Change folder"}
        </button>
        <button onClick={() => native.backupStop()}>Stop</button>
      </div>
    </div>
  );
}
