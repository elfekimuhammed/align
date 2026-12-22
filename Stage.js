// The one canvas the affirmations' light is drawn on.
//
// It is made once, ahead of time when the app is idle, and kept: opening the
// affirmations only has to put it on the page, so the light is there at once
// instead of after a graphics context and its shaders have been built. The
// drawing runs in a worker, so nothing the page does (a tap, new words being
// set) can hold up a frame of a move. Browsers that cannot hand a canvas to a
// worker draw it on the page's thread.
import { createLight } from "./Light";
import LightWorker from "./light.worker.js?worker&inline";

const LEVEL = "align.light";
let stage = null;

export function getStage() {
  if (stage) return stage;
  const canvas = document.createElement("canvas"),
    saved = () => {
      try {
        return +localStorage.getItem(LEVEL) || 0;
      } catch {
        return 0;
      }
    },
    keep = (n) => {
      try {
        localStorage.setItem(LEVEL, n);
      } catch {}
    };
  canvas.setAttribute("aria-hidden", "true");
  stage = { canvas, failed: false, onfail: null };
  const fail = () => {
    stage.failed = true;
    stage.onfail?.();
  };
  const here = () => {
    const l = createLight(canvas, { level: saved(), fail, onLevel: keep });
    if (!l) stage.failed = true;
    stage.call = (name, ...args) => l?.[name](...args);
  };
  if (canvas.transferControlToOffscreen && typeof Worker === "function") {
    const worker = new LightWorker({ name: "light" }),
      off = canvas.transferControlToOffscreen();
    worker.onmessage = ({ data: [what, n] }) =>
      what === "level" ? keep(n) : fail();
    worker.onerror = fail;
    worker.postMessage(["canvas", off, saved()], [off]);
    stage.call = (...args) => worker.postMessage(args);
  } else here();
  // Size and visibility come from the page. The posters fill the screen, so
  // the size is known before they open.
  stage.call("size", innerWidth, innerHeight);
  const size = () =>
    canvas.isConnected &&
    stage.call("size", canvas.clientWidth, canvas.clientHeight);
  new ResizeObserver(size).observe(canvas);
  document.addEventListener("visibilitychange", () => {
    if (stage.open) stage.call("run", !document.hidden);
  });
  return stage;
}
