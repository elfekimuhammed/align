import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { sample } from "./fixture.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 940 },
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => console.error(e));
  await page.addInitScript((data) => {
    if (!localStorage.getItem("align.personal.v1"))
      localStorage.setItem("align.personal.v1", data);
  }, JSON.stringify(sample()));
  await page.goto("http://localhost:5173/dist/index.html");
  // The first visible button of that name: pages kept mounted but hidden
  // can hold one too.
  const click = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .first()
      .click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "/tmp/d.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/m.png" });
  assert.ok(
    await page
      .locator("header img")
      .evaluate(
        (img) =>
          img.naturalWidth > 0 &&
          img.src.startsWith("data:image/svg+xml") &&
          document.querySelector('link[rel="icon"]').href === img.src,
      ),
  );
  await page.getByRole("heading", { name: "Welcome, Alex." }).waitFor();
  // The header waiting in index.html for the script is the one the app draws,
  // so nothing jumps at launch.
  const [waiting, drawn] = await page.evaluate(async () => {
    const path = (root) => {
        const out = [root.querySelector("header strong").textContent.trim()];
        for (
          let e = root.querySelector(".brand img");
          e.id !== "root";
          e = e.parentElement
        )
          out.push(e.tagName + "." + e.className);
        return out.join(" ");
      },
      html = await (await fetch("/")).text();
    return [new DOMParser().parseFromString(html, "text/html"), document].map(
      path,
    );
  });
  assert.equal(waiting, drawn);
  await click("Read your tenets");
  const dialog = page.getByRole("dialog", { name: "Affirmations" });
  await click("Begin");
  await dialog
    .getByText("I see possibilities rather than limitations.")
    .first()
    .waitFor();
  // The tenets go round until you finish.
  for (let i = 0; i < 4; i++) await page.locator(".affirm-tap").click();
  await dialog.getByText(/Round 2/).waitFor();
  await click("Finish");
  await dialog.waitFor({ state: "detached" });
  // Reading them all is kept with the day, and a tenet opens its own poster.
  await page.getByText("✓ read").waitFor();
  await click("Read Ambition");
  await dialog.getByText(/^Tenet 02/).waitFor();
  await page.keyboard.press("ArrowLeft");
  await dialog.getByText(/^Tenet 01/).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  // A rated vital folds to a line, and the next one stays where it was.
  const mood = page.getByRole("button", { name: "Mood 3", exact: true });
  await mood.scrollIntoViewIfNeeded();
  const at = (await mood.boundingBox()).y;
  await click("Stress 5");
  await page.getByRole("button", { name: "Stress: 5", exact: true }).waitFor();
  await page.locator(".measure.folded").waitFor();
  assert.ok(Math.abs((await mood.boundingBox()).y - at) < 1);
  await click("Mood Skip");
  // One at a time: starts at the first vital still open, moves on by itself,
  // and what was given stays if you stop halfway.
  await click("Rate your day");
  const evening = page.getByRole("dialog", { name: "Evening check-in" });
  await evening.getByRole("group", { name: "Rate Drive" }).waitFor();
  await evening.getByRole("button", { name: "Drive 4" }).click();
  await evening.getByRole("group", { name: "Rate Discipline" }).waitFor();
  await page.keyboard.press("2");
  await evening.getByRole("group", { name: "Rate Health" }).waitFor();
  await page.keyboard.press("ArrowLeft");
  assert.equal(
    await evening
      .getByRole("button", { name: "Discipline 2" })
      .getAttribute("aria-pressed"),
    "true",
  );
  // Moving on past one that is rated leaves its rating alone.
  await evening.getByRole("button", { name: "Next" }).click();
  await evening.getByRole("group", { name: "Rate Health" }).waitFor();
  await evening.getByRole("button", { name: "Finish" }).click();
  await evening.waitFor({ state: "detached" });
  // A rated vital is one line. A tap opens it, and a number tapped again
  // clears it.
  await click("Drive: 4");
  assert.equal(
    await page.getByLabel("Drive 4").getAttribute("aria-pressed"),
    "true",
  );
  await click("Drive 4");
  await click("Discipline: 2");
  await click("Discipline 2");
  await click("Library");
  // Wait for the page switch to finish: Today's setup card also has a
  // "New tenet" button until it is hidden.
  await page.locator("main:not([data-stale])").waitFor();
  await page.getByRole("heading", { name: "My library" }).waitFor();
  await click("New tenet");
  await page.getByLabel("Name").fill("Care");
  await click("Save tenet");
  await click("Vitals");
  await click("New vital");
  await page.getByLabel("Name").fill("Energy");
  await click("Care");
  await click("Health");
  await click("Save vital");
  await click("Commitments");
  await click("New commitment");
  await page.getByLabel("Name").fill("Exercise");
  // Feeding a vital brings its tenets; they aren't picked twice.
  await click("Energy");
  await page
    .locator("form .hint", { hasText: /Health.*Care|Care.*Health/ })
    .waitFor();
  await click("Times / week");
  await click("More");
  await click("Save commitment");
  await click("Today");
  await click("Done: Exercise");
  await page.getByLabel("1 of 4 this week").waitFor();
  await click("Done: Morning routine");
  assert.equal(
    await page.getByLabel("Undo Morning routine").getAttribute("aria-pressed"),
    "true",
  );
  await click("Stacks");
  // The stack was finished from Today, so every habit is ticked.
  await click("Open Morning routine");
  await page.getByText("✓ Stack done").waitFor();
  await click("Edit");
  await click("+ Add habit");
  // Reuse a commitment as a habit: one tap does both.
  await page.getByRole("button", { name: /^Exercise/ }).click();
  await click("+ Add habit");
  await page.getByLabel("Habit", { exact: true }).fill("Water");
  await click("Save habit");
  await click("Done editing");
  // A new habit reopens the stack; ticking it finishes it again.
  await click("Done: Water");
  await page.getByText("✓ Stack done").waitFor();
  await click("Undo Exercise");
  // Android's Back closes the sheet, whichever part of the app opened it.
  assert.equal(await page.evaluate(() => alignBack()), true);
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  await click("Today");
  // Exercise stays among commitments and is a habit in the stack too:
  // ticking it in one place ticks the other.
  await page.getByLabel("0 of 4 this week").waitFor();
  await page.locator(".commit h3", { hasText: "Exercise" }).waitFor();
  await click("Open Morning routine");
  await page.locator(".check", { hasText: "Exercise" }).click();
  // Done in the stack, so the commitment is done too (it moves to the tray).
  await page
    .locator('.check[aria-pressed="true"]', { hasText: "Exercise" })
    .waitFor();
  await click("Close");
  assert.ok((await page.getByLabel("Undo Exercise").count()) > 0);
  await page.reload();
  // A second vital, to have two lines to choose between.
  await click("Drive 5");
  await click("Analysis");
  await page.locator(".hud-big b", { hasText: "5.00" }).waitFor();
  await click("YTD");
  await page.getByText(/^year to date/).waitFor();
  // Vitals: a tap shows one alone, another joins it, Release lets them go.
  const lines = (n) =>
    page.waitForFunction(
      (n) => document.querySelectorAll(".trend-line").length === n,
      n,
    );
  const shown = await page.locator(".legend-item").count();
  assert.ok(shown > 1);
  await lines(shown);
  await page.locator(".legend-item").nth(0).click();
  await lines(1);
  await page.locator(".legend-item").nth(1).click();
  await lines(2);
  await page.locator(".legend-item").nth(0).click();
  await lines(1);
  await click("Release the filter");
  await lines(shown);
  await click("Today");
  await page.getByLabel("Choose date").fill("2025-10-10");
  await click("Stress 2");
  await click("Today");
  await click("Analysis");
  await page.locator(".hud-big b", { hasText: "5.00" }).waitFor();
  await click("Settings");
  const download = page.waitForEvent("download");
  await click("Export backup");
  const file = await (await download).path();
  page.on("dialog", (d) => d.accept());
  await click("Today");
  await click("Stress: 5");
  await click("Stress 1");
  await click("Settings");
  await page.locator("input[type=file]").setInputFiles(file);
  await click("Today");
  // The restore reads the file asynchronously: wait for its rating.
  await page
    .getByRole("button", { name: "Stress: 5", exact: true })
    .filter({ visible: true })
    .waitFor();
  console.log("passed");
} finally {
  await browser.close();
}
