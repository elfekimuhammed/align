import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { sample } from "./fixture.js";
import { dateKey } from "./model.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => console.error(e));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript((data) => {
    if (!localStorage.getItem("align.personal.v1"))
      localStorage.setItem("align.personal.v1", data);
  }, JSON.stringify(sample()));
  await page.addInitScript((day) => {
    window.AlignNative = {
      refreshSignals: () =>
        window.receiveSignals({
          network: "Office",
          running: true,
          status: "Work network detected",
          supported: true,
          screen: true,
          access: true,
          days: {
            [day]: {
              first: Date.now(),
              last: Date.now(),
              screen: 100,
              unlocks: 10,
              work: 35,
            },
          },
        }),
    };
  }, dateKey());
  await page.goto("http://localhost:5173/dist/index.html");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Correct totals");
  await page.getByLabel("Screen minutes").fill("67");
  await click("Save corrections");
  await click("Refresh");
  await click("Open phone signals");
  await page.getByText("Edited · 67").waitFor();
  await click("Close");
  await click("Library");
  await click("Automations");
  await click("New link");
  await page
    .getByLabel("Mark complete")
    .selectOption({ label: "Morning routine / Work" });
  await click("Save link");
  await click("Approve");
  await click("Stacks");
  await click("Open Morning routine");
  await page.getByText("Done all · 1 of 5").waitFor();
  await click("Close");
  await click("Library");
  await click("Automations");
  await click("Undo completion");
  await click("Unlink");
  await click("New link");
  await page.getByLabel("When").selectOption("screen");
  await page.getByLabel("Reaches at least").fill("60");
  await page
    .getByLabel("Mark complete")
    .selectOption({ label: "Morning routine / Yoga" });
  await page.getByLabel("Approval").selectOption("auto");
  await click("Allow automatic");
  await page.reload();
  await click("Library");
  await click("Automations");
  await page.getByText("Completed", { exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/tmp/auto.png" });
  await click("Pause");
  await click("Resume");
  await click("Undo completion");
  await click("Stacks");
  await click("Open Morning routine");
  await page.getByRole("button", { name: "Done all", exact: true }).waitFor();
  console.log("Automation flow passed");
} finally {
  await browser.close();
}
