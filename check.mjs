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
  page.setDefaultTimeout(2500);
  page.on("pageerror", (e) => console.error(e));
  await page.addInitScript((data) => {
    if (!localStorage.getItem("align.personal.v1"))
      localStorage.setItem("align.personal.v1", data);
  }, JSON.stringify(sample()));
  await page.goto("http://localhost:5173/dist/index.html");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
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
  await page.getByText("Welcome, Alex.").waitFor();
  await click("Read your tenets");
  await click("Begin");
  await page
    .getByRole("dialog", { name: "Affirmations" })
    .getByText("01 / 04")
    .waitFor();
  for (const step of ["Show all", "Show all"]) {
    const next = page.getByRole("button", { name: step, exact: true });
    if (await next.isVisible()) await next.click();
  }
  await page
    .getByRole("dialog", { name: "Affirmations" })
    .getByText("I see possibilities rather than limitations.")
    .waitFor();
  for (let i = 0; i < 30; i++) {
    const end = page.getByRole("button", {
      name: "Start check-in",
      exact: true,
    });
    if (await end.isVisible()) break;
    await page.locator(".affirm-bar .primary").click();
  }
  await page
    .getByRole("dialog", { name: "Affirmations" })
    .getByText("You're aligned, Alex.")
    .waitFor();
  await click("Start check-in");
  await click("Stress 5");
  await click("Mood Skip");
  await click("Library");
  await click("New tenet");
  await page.getByLabel("Name").fill("Care");
  await click("Save tenet");
  await click("Measures");
  await click("New measure");
  await page.getByLabel("Name").fill("Energy");
  await click("Care");
  await click("Health");
  await click("Save measure");
  await click("Commitments");
  await click("New commitment");
  await page.getByLabel("Name").fill("Exercise");
  await click("Health");
  await click("Care");
  await click("Save commitment");
  await click("Today");
  await click("Log actual");
  await page.getByLabel("Actual min").fill("18");
  await click("Save progress");
  await click("Stacks");
  await click("Insert");
  await page.getByLabel("Habit", { exact: true }).fill("Water");
  await click("Save habit");
  await click("Later");
  await click("Mark done");
  await page.reload();
  await click("Analysis");
  await click("Open Health");
  await page.getByText(/1 partial/).waitFor();
  await page.getByText(/Average 5.00/).waitFor();
  await click("Today");
  await page.getByLabel("Choose date").fill("2025-10-10");
  await click("Stress 2");
  await click("Today");
  await click("Analysis");
  await page.getByText(/Average 5.00/).waitFor();
  await click("Settings");
  const download = page.waitForEvent("download");
  await click("Export backup");
  const file = await (await download).path();
  page.on("dialog", (d) => d.accept());
  await click("Today");
  await click("Stress 1");
  await click("Settings");
  await page.locator("input[type=file]").setInputFiles(file);
  await click("Today");
  assert.equal(
    await page.getByLabel("Stress 5").getAttribute("aria-pressed"),
    "true",
  );
  console.log("passed");
} finally {
  await browser.close();
}
