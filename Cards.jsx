import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// ---------- the strip between cards ----------
// Hazard stripes with the next card's name between them. They run
// all the time, and rush outward when their card powers up.
export const Strip = ({ name }) => (
  <div className="hazard" aria-hidden="true">
    <i />
    <b>{name}</b>
    <i />
  </div>
);

// ---------- a card ----------
// `note` says where it stands, under its title; `done` (0 to 1) fills the
// line at the foot of its header.
export function Panel({ title, note, done, action, className, children }) {
  return (
    <>
      <Strip name={title} />
      <section className={className}>
        <div className={done === 1 ? "row head full" : "row head"}>
          <i className="floor" aria-hidden="true" />
          <div>
            <h2>{title}</h2>
            {note && <small>{note}</small>}
          </div>
          {action && <div className="head-do">{action}</div>}
          {done != null && (
            <i
              className="head-bar"
              aria-hidden="true"
              style={{ transform: `scaleX(${done})` }}
            />
          )}
        </div>
        {children}
      </section>
    </>
  );
}

// ---------- one tap away ----------
// A row that opens a sheet. The brackets are the same everywhere: what
// carries them has more behind it.
export const Door = ({ children, value, onClick, label }) => (
  <button className="door" onClick={onClick} aria-label={label}>
    <span>{children}</span>
    {value != null && <small>{value}</small>}
    <i aria-hidden="true">[+]</i>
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
// card that opened it, whose cut corner would cut the sheet too.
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

// ---------- power ----------
// The card you are on is lit; the others wait, dimmed. A line across the
// screen decides, and sinks from its upper part to its lower part as the page
// goes by, so the first card and the last get their turn too. Touching a card
// lights it at once. It only looks while the page moves or changes size.
const CARDS = [".keep:not([hidden])  section", ".links-page section"].join(",");
// The stripes, the floors and the running light all step twenty times a
// second. Started from the same moment they step together, so the screen is
// drawn once for all of them.
const inStep = (main) => {
  for (const a of main.getAnimations({ subtree: true }))
    if (a.animationName?.endsWith("-run")) a.startTime = 0;
};
export function usePower(ref, on, what) {
  useEffect(() => {
    const main = ref.current;
    if (!main || !on) return;
    let frame = 0,
      held = null,
      heldAt = 0;
    const look = () => {
      frame = 0;
      let moved = false;
      const cards = [...main.querySelectorAll(CARDS)],
        room = document.documentElement.scrollHeight - innerHeight,
        boxes = cards.map((el) => el.getBoundingClientRect()),
        line = innerHeight * (0.35 + 0.45 * Math.min(1, scrollY / (room || 1))),
        // 0 inside a card, else how far off it is.
        off = boxes.map((b) => Math.max(b.top - line, line - b.bottom, 0)),
        near = Math.min(...off);
      if (held && (Math.abs(scrollY - heldAt) > 60 || !cards.includes(held)))
        held = null;
      cards.forEach((el, i) => {
        // A page that hardly scrolls has nothing to choose between.
        const lit = room < 120 || (held ? el === held : off[i] === near);
        if (lit === el.hasAttribute("data-lit")) return;
        moved = true;
        el.toggleAttribute("data-lit", lit);
        const strip = el.previousElementSibling;
        if (strip?.className === "hazard")
          strip.toggleAttribute("data-lit", lit);
      });
      main.toggleAttribute("data-power", cards.length > 1);
      if (moved) inStep(main);
    };
    const soon = () => (frame ||= requestAnimationFrame(look)),
      touch = (e) => {
        const card = e.target.closest?.(CARDS);
        if (!card || card.hasAttribute("data-lit")) return;
        held = card;
        heldAt = scrollY;
        soon();
      },
      size = new ResizeObserver(soon);
    look();
    size.observe(main);
    addEventListener("scroll", soon, { passive: true });
    main.addEventListener("click", touch);
    main.addEventListener("focusin", touch);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      removeEventListener("scroll", soon);
      main.removeEventListener("click", touch);
      main.removeEventListener("focusin", touch);
    };
  }, [on, what]);
}
