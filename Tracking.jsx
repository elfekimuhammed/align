import React, { useEffect, useState } from "react";
import { avg, score, dayOf } from "./model";

const native = window.AlignNative;
const fields = {
  screen: "Screen minutes",
  unlocks: "Unlocks",
  work: "Work Wi-Fi minutes",
};
const refresh = () => native?.refreshSignals?.(true);
const time = (t) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const value = (day, k) => day?.corrections?.[k] ?? day?.signals?.[k];

export function useTracking(set) {
  const [status, show] = useState(null);
  useEffect(() => {
    if (!native?.refreshSignals) return;
    window.refreshAlign = refresh;
    window.receiveSignals = ({ days, ...state }) => {
      // Same content keeps the same object, so nothing re-renders.
      show((prev) =>
        prev && JSON.stringify(prev) === JSON.stringify(state) ? prev : state,
      );
      if (!days) return;
      set((db) => {
        if (!db) return db;
        const next = { ...db.days };
        let changed = false;
        for (const [day, signals] of Object.entries(days)) {
          const row = next[day] || {};
          if (
            Object.keys(signals).some((k) => signals[k] !== row.signals?.[k])
          ) {
            next[day] = { ...row, signals: { ...row.signals, ...signals } };
            changed = true;
          }
        }
        return changed ? { ...db, days: next } : db;
      });
    };
    refresh();
    const id = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    return () => {
      delete window.receiveSignals;
      delete window.refreshAlign;
      clearInterval(id);
    };
  }, [set]);
  return status;
}

export function TrackingSettings({ status: s }) {
  const [name, change] = useState("");
  if (!native?.refreshSignals) return null;
  if (!s) return <section>Reading Android settings…</section>;
  return (
    <section>
      <h2>Phone tracking</h2>
      <article>
        <h3>Work Wi-Fi</h3>
        <p>
          Match one network name to estimate time at work. Android needs precise
          location, Location turned on and notifications. Start while ALIGN is
          open. Tap Start again after each permission prompt.
        </p>
        {s.running ? (
          <>
            <p>
              {s.network} · {s.status}
            </p>
            <button
              className="chip"
              onClick={() => native.tracking("stop", "")}
            >
              Stop monitoring
            </button>
          </>
        ) : (
          <>
            <label>
              Work network name
              <input
                maxLength={64}
                placeholder={s.network || "Leave blank to use current Wi-Fi"}
                value={name}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <div className="choices">
              <button
                className="primary"
                onClick={() => native.tracking("start", name || s.network)}
              >
                Start monitoring
              </button>
              {s.network && (
                <button
                  onClick={() => {
                    change("");
                    native.tracking("forget", "");
                  }}
                >
                  Forget network
                </button>
              )}
            </div>
            {s.status !== "Stopped" && <p>{s.status}</p>}
          </>
        )}
        <p>
          This is the only part of ALIGN that runs in the background, with a
          notification you can stop from. It hears the moment Wi-Fi connects or
          drops and otherwise checks every 15 minutes. Gaps longer than that are
          left out. Restart after a reboot or if Android stops the service.
        </p>
      </article>
      <article>
        <h3>Screen time and unlocks</h3>
        {!s.supported ? (
          <p>Requires Android 9 or newer.</p>
        ) : (
          <>
            <p>
              Enable Usage Access for ALIGN, then turn on import. Android keeps
              this history itself; nothing of ALIGN runs in the background for
              it. ALIGN reads up to seven days of screen and lock events while
              it's open, and widgets read today's unlocks when they refresh
              (about every 30 minutes). Only daily totals are saved, plus
              today's unlock times while the app is open. No app names or screen
              contents are stored.
            </p>
            <div className="choices">
              <button onClick={() => native.tracking("access", "")}>
                {s.access ? "Manage Usage Access" : "Allow Usage Access"}
              </button>
              <button
                className="chip"
                disabled={!s.access && !s.screen}
                onClick={() =>
                  native.tracking("screen", s.screen ? "off" : "on")
                }
              >
                {s.screen ? "Stop import" : "Enable import"}
              </button>
            </div>
            {s.screen && !s.access && (
              <p>Import paused until Usage Access is restored.</p>
            )}
          </>
        )}
      </article>
      <p>
        Stopping keeps past totals. Backups include daily estimates and
        corrections. Network names stay on this phone.
      </p>
    </section>
  );
}

export function DailySignals({ record, patch, status }) {
  const [editing, edit] = useState(false);
  if (
    !record.signals &&
    !record.corrections &&
    !status?.screen &&
    !status?.network
  )
    return null;
  const s = record.signals || {};
  return (
    <section>
      <div className="row">
        <h2>Phone signals</h2>
        {native?.refreshSignals && <button onClick={refresh}>Refresh</button>}
      </div>
      {status?.running && <p>Now · {status.status}</p>}
      {s.first && (
        <p>
          First work Wi-Fi match {time(s.first)} · Last {time(s.last)}
        </p>
      )}
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const corrections = {};
            for (const [key, val] of new FormData(e.target))
              if (val !== "") corrections[key] = Number(val);
            patch({ corrections });
            edit(false);
          }}
        >
          <p>Leave blank to use the automatic estimate.</p>
          {Object.entries(fields).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                type="number"
                name={k}
                min="0"
                max={k === "unlocks" ? 99999 : 1500}
                placeholder={String(s[k] ?? "Unknown")}
                defaultValue={record.corrections?.[k] ?? ""}
              />
            </label>
          ))}
          <div className="row">
            <button type="button" onClick={() => edit(false)}>
              Cancel
            </button>
            <button className="primary">Save corrections</button>
          </div>
        </form>
      ) : (
        <>
          {Object.entries(fields).map(([k, label]) => (
            <article className="row" key={k}>
              {label}
              <small>
                {record.corrections?.[k] != null ? "Edited · " : ""}
                {value(record, k) ?? "—"}
              </small>
            </article>
          ))}
          <p>
            Estimates only. A network match suggests presence. Blank means
            unknown.
          </p>
          <button onClick={() => edit(true)}>Correct totals</button>
        </>
      )}
    </section>
  );
}

export function SignalAnalysis({ dates, db, rows }) {
  const [metric, select] = useState("screen");
  const [id, choose] = useState("");
  if (!dates.some((d) => db.days[d]?.signals || db.days[d]?.corrections))
    return null;
  const row = rows.find((r) => r.id === id) || rows[0];
  const today = dayOf();
  const samples = dates
    .map((d) => ({
      d,
      x: value(db.days[d], metric),
      y: db.days[d]?.ratings?.[row?.id],
    }))
    .filter((p) => Number.isFinite(p.x) && p.d !== today);
  const paired = samples.filter((p) => score(p.y));
  const median = paired.map((p) => p.x).sort((a, b) => a - b)[
    Math.floor(paired.length / 2)
  ];
  const lower = paired.filter((p) => p.x < median),
    higher = paired.filter((p) => p.x >= median);
  return (
    <section>
      <div className="row">
        <h2>Phone patterns</h2>
      </div>
      <label>
        Signal
        <select value={metric} onChange={(e) => select(e.target.value)}>
          {Object.entries(fields).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <p>
        {samples.length
          ? "Daily average " +
            avg(samples.map((p) => p.x)).toFixed(1) +
            " across " +
            samples.length +
            " past days."
          : "No past days recorded yet."}{" "}
        Today and unknown values are excluded.
      </p>
      {row && (
        <>
          <label>
            Compare with
            <select value={row.id} onChange={(e) => choose(e.target.value)}>
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            {lower.length >= 3 && higher.length >= 3
              ? row.name +
                " averaged " +
                avg(lower.map((p) => p.y)).toFixed(2) +
                " below " +
                median +
                " (" +
                lower.length +
                " days) and " +
                avg(higher.map((p) => p.y)).toFixed(2) +
                " at or above it (" +
                higher.length +
                " days). This comparison uses your median and cannot show cause."
              : "Need three rated days below your median and three at or above it."}
          </p>
        </>
      )}
    </section>
  );
}
