import { chromium } from "playwright-core";
import { sample } from "./fixture.js";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  // The dot field draws in a worker; count its frames there.
  let worker = null;
  p.on("worker", (w) => (worker = w));
  await p.addInitScript((db) => {
    localStorage.setItem("align.personal.v1", JSON.stringify(db));
    window.stats = { widget: 0, callbacks: 0, paints: 0, ms: 0 };
    window.AlignNative = { widget: () => stats.widget++ };
    const raf = requestAnimationFrame,
      clear = CanvasRenderingContext2D.prototype.clearRect;
    window.requestAnimationFrame = (fn) =>
      raf((t) => {
        stats.callbacks++;
        const start = performance.now();
        fn(t);
        stats.ms += performance.now() - start;
      });
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      stats.paints++;
      return clear.apply(this, args);
    };
  }, sample());
  await p.goto("http://localhost:5173/dist/index.html");
  await p.waitForSelector(".hero .field");
  await p.waitForTimeout(300);
  assert.ok(worker, "the field runs in a worker");
  await worker.evaluate(() => {
    self.drawn = 0;
    const clear = OffscreenCanvasRenderingContext2D.prototype.clearRect;
    OffscreenCanvasRenderingContext2D.prototype.clearRect = function (...a) {
      self.drawn++;
      return clear.apply(this, a);
    };
  });
  const measure = async () => {
    await p.evaluate(() =>
      Object.assign(stats, { callbacks: 0, paints: 0, ms: 0 }),
    );
    await worker.evaluate(() => (self.drawn = 0));
    await p.waitForTimeout(600);
    return {
      ...(await p.evaluate(() => stats)),
      worker: await worker.evaluate(() => self.drawn),
    };
  };
  for (let i = 0; i < 8; i++)
    await p.evaluate(() => dispatchEvent(new Event("resize")));
  for (let i = 0; i < 6; i++)
    await p.setViewportSize({ width: 390 + (i % 2), height: 844 });
  const visible = await measure();
  await p.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await p.waitForTimeout(180);
  const hidden = await measure();
  await p.getByRole("button", { name: "Stress 5", exact: true }).click();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(180);
  const still = await measure();
  console.log({ visible, hidden, still, errors });
  assert.deepEqual(errors, []);
  // The field animates, entirely off the page's own thread.
  assert.ok(visible.worker > 5);
  assert.equal(visible.paints, 0);
  // Scrolled out of view or still: no frames.
  assert.equal(hidden.worker, 0);
  assert.ok(still.worker <= 1);
  assert.equal(still.paints, 0);
  // Once on load and once for the rating, which the widgets show.
  assert.equal(still.widget, 2);
} finally {
  await browser.close();
}
