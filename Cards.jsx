import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// ---------- a card ----------
// `note` says where it stands, under its title; `done` (0 to 1) fills the
// thin line under its header.
export function Panel({ title, note, done, action, className, children }) {
  return (
    <section className={className}>
      <div className={done === 1 ? "row head full" : "row head"}>
        <div>
          <h2>{title}</h2>
          {note && <small>{note}</small>}
        </div>
        {action && <div className="head-do">{action}</div>}
      </div>
      {done != null && (
        <div className="head-bar" aria-hidden="true">
          <i style={{ transform: `scaleX(${done})` }} />
        </div>
      )}
      {children}
    </section>
  );
}

// ---------- one tap away ----------
// The arrow is the same everywhere: what carries it has more behind it.
export const More = () => (
  <svg className="more" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);
// A row that opens a sheet.
export const Door = ({ children, value, onClick, label }) => (
  <button className="door" onClick={onClick} aria-label={label}>
    <span>{children}</span>
    {value != null && <small>{value}</small>}
    <More />
  </button>
);
// What such a row opens.
export const Sheet = ({ open, close, kicker, title, actions, children }) => (
  <Modal close={close}>
    {open && (
      <div className="lib-sheet">
        {kicker && <small className="kicker">{kicker}</small>}
        <h2>{title}</h2>
        {children}
        <div className="row lib-sheet-actions">
          <button onClick={close}>Close</button>
          {actions}
        </div>
      </div>
    )}
  </Modal>
);

// A sheet, open while it has something to show. It stays mounted a moment
// after that, to leave the way it came. It lives beside the page, not in the
// card that opened it.
export function Modal({ close, children }) {
  const open = !!children,
    [there, setThere] = useState(open),
    last = useRef(null),
    // Every opening starts afresh, even while the last one is still leaving.
    [opening, count] = useState(0),
    [was, setWas] = useState(open),
    ref = useRef();
  if (open !== was) {
    setWas(open);
    if (open) count(opening + 1);
  }
  if (open) last.current = children;
  if (open && !there) setThere(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open) {
      if (!el.open) {
        el.showModal();
        // It takes the focus to its first button, which may be at its foot.
        el.scrollTop = 0;
      }
      return;
    }
    el.close();
    // With motion off there is nothing to wait for.
    const out = el.getAnimations().find((a) => a.animationName);
    if (!out) return setThere(false);
    let back = false;
    out.finished.then(
      () => back || setThere(false),
      () => {},
    );
    return () => {
      back = true;
    };
  }, [open, there]);
  if (!there) return null;
  return createPortal(
    <dialog
      ref={ref}
      className={open ? undefined : "leaving"}
      aria-hidden={!open || undefined}
      onCancel={(e) => {
        // Only its own: a sheet opened from this one closes by itself.
        if (e.target === ref.current) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet" key={opening}>
        {open ? children : last.current}
      </div>
    </dialog>,
    document.querySelector(".app") || document.body,
  );
}
// Android's Back closes the sheet on top, whichever part of the app opened it.
export function closeTop() {
  const top = [...document.querySelectorAll("dialog[open]")].at(-1);
  top?.dispatchEvent(new Event("cancel", { cancelable: true }));
  return !!top;
}
