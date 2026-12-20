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
  const measure = async () => {
    await p.evaluate(() =>
      Object.assign(stats, { callbacks: 0, paints: 0, ms: 0 }),
    );
    await p.waitForTimeout(600);
    return p.evaluate(() => stats);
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
  assert.ok(visible.paints > 0);
  assert.equal(hidden.callbacks, 0);
  assert.equal(hidden.paints, 0);
  assert.equal(still.callbacks, 0);
  // Once on load and once for the rating, which the widgets show.
  assert.equal(still.widget, 2);
} finally {
  await browser.close();
}
