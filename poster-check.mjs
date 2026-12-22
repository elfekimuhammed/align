import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { sample } from "./fixture.js";
// Names on the posters stay on the screen whatever the phone's text size,
// also when they are opened before their typefaces were made ready.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const NAMES = [
  "Curiosity",
  "Discipline",
  "Responsibility",
  "Mental well-being",
];
let seen = 0;
const off = [];
const run = async (zoom) => {
  const page = await browser.newPage({
    viewport: { width: 384, height: 750 },
    hasTouch: true,
    isMobile: true,
  });
  page.on("pageerror", (e) => off.push(String(e)));
  const db = sample();
  db.tenets.forEach((t, i) =>
    Object.assign(t, { name: NAMES[i % 4], detail: "Living fully" }),
  );
  await page.addInitScript(
    (d) => localStorage.setItem("align.personal.v1", d),
    JSON.stringify(db),
  );
  await page.goto("http://localhost:5173/dist/index.html");
  await page.addStyleTag({
    content: `html { text-size-adjust: ${zoom}% !important }
      .words * { animation: none !important }`,
  });
  await page.getByRole("button", { name: "Read your tenets" }).click();
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(800);
    const at = await page.evaluate(() => {
      const words = document.querySelector(".words:not(.leaving)");
      // These run off the sides on purpose, or do not lie flat.
      if (!words || /l-(marquee|side)/.test(words.className)) return null;
      const edges = [...words.querySelectorAll("h2 .ch, h2 .w")].map((e) => {
        const box = e.getBoundingClientRect(),
          pad = parseFloat(getComputedStyle(e).paddingRight);
        return [box.left + pad, box.right - pad];
      });
      return {
        what: words.className + " " + words.style.getPropertyValue("--f"),
        left: Math.min(...edges.map((x) => x[0])),
        right: Math.max(...edges.map((x) => x[1])) - innerWidth,
      };
    });
    if (at && Number.isFinite(at.left)) {
      seen++;
      if (at.left < -2 || at.right > 2)
        off.push(`${zoom}% ${JSON.stringify(at)}`);
    }
    await page.keyboard.press("ArrowRight");
  }
  await page.close();
};
try {
  await Promise.all([100, 110, 130, 150].map(run));
  assert.deepEqual(off, []);
  assert.ok(seen > 20);
  console.log(`Posters passed: ${seen} names inside the screen`);
} finally {
  await browser.close();
}
