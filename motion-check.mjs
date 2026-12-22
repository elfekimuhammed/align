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
  // The dot field, the glows behind the cards and the affirmations' light
  // each draw in a worker; count their frames there.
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
  // The light is made ready a few seconds in, while the app is idle.
  const deadline = Date.now() + 15000;
  while (p.workers().length < 3 && Date.now() < deadline)
    await p.waitForTimeout(100);
  const workers = {};
  for (const w of p.workers()) workers[await w.evaluate(() => name)] = w;
  assert.deepEqual(Object.keys(workers).sort(), ["dots", "glow", "light"]);
  for (const w of [workers.dots, workers.glow])
    await w.evaluate(() => {
      self.drawn = 0;
      const clear = OffscreenCanvasRenderingContext2D.prototype.clearRect;
      OffscreenCanvasRenderingContext2D.prototype.clearRect = function (...a) {
        self.drawn++;
        return clear.apply(this, a);
      };
    });
  await workers.light.evaluate(() => {
    self.drawn = 0;
    const raf = requestAnimationFrame;
    self.requestAnimationFrame = (f) => (self.drawn++, raf(f));
  });
  const measure = async () => {
    await p.evaluate(() =>
      Object.assign(stats, { callbacks: 0, paints: 0, ms: 0 }),
    );
    for (const w of Object.values(workers))
      await w.evaluate(() => (self.drawn = 0));
    await p.waitForTimeout(600);
    const frames = await p.evaluate(() => stats);
    for (const [k, w] of Object.entries(workers))
      frames[k] = await w.evaluate(() => self.drawn);
    return frames;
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
  assert.ok(visible.dots > 5);
  // The glows take a few frames a second, and the light none until opened.
  assert.ok(visible.glow > 1 && visible.glow < 10);
  assert.equal(visible.light, 0);
  assert.equal(visible.paints, 0);
  // Scrolled out of view or still: no frames.
  assert.equal(hidden.dots, 0);
  assert.ok(still.dots <= 1);
  assert.ok(still.glow <= 1);
  assert.equal(still.paints, 0);
  // Once on load and once for the rating, which the widgets show.
  assert.equal(still.widget, 2);
} finally {
  await browser.close();
}
