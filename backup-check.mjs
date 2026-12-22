import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { sample } from "./fixture.js";
import { initial } from "./model.js";
// Automatic backup, against a stand-in for the Android side (Backup.java).
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const open = async (data, folder, extra = {}) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(
    ([data, state]) => {
      localStorage.setItem("align.personal.v1", data);
      window.copies = [];
      window.fail = false;
      const tell = () => setTimeout(() => window.receiveBackup({ ...state }));
      window.AlignNative = {
        backupState: () => JSON.stringify(state),
        backupFolder: () => ((state.folder = "Align copies"), tell()),
        backupStop: () => ((state.folder = ""), tell()),
        backupCopy: (json, day, seal) => {
          if (!window.fail) window.copies.push({ json, day, seal });
          state.failed = window.fail;
          if (!window.fail) state.at = Date.now();
          tell();
        },
      };
      // Putting the app away, as Android reports it.
      window.away = (hidden) => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          get: () => hidden,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      };
    },
    [JSON.stringify(data), { folder, at: 0, failed: false, ...extra }],
  );
  await page.goto("http://localhost:5173/dist/index.html");
  await page.locator("nav").waitFor();
  page.copies = () => page.evaluate(() => window.copies);
  page.press = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  return page;
};
const flows = {
  "pick a folder, change something, erase": async () => {
    const page = await open(sample(), "");
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.away(true), window.away(false)));
    assert.equal((await page.copies()).length, 0);
    await page.press("Settings");
    await page.press("Back up automatically");
    await page.getByText("Backing up by itself").waitFor();
    await page.getByText(/Last copy today at/).waitFor();
    let copies = await page.copies();
    assert.equal(copies.length, 1);
    assert.match(copies[0].day, /^\d{4}-\d\d-\d\d$/);
    assert.equal(copies[0].seal, false);
    // Nothing changed: putting the app away writes nothing.
    await page.evaluate(() => (window.away(true), window.away(false)));
    assert.equal((await page.copies()).length, 1);
    // A change straight before the app is put away is in the copy.
    await page.press("Today");
    await page.evaluate(() => {
      document.querySelector('[aria-label="Drive 4"]').click();
      window.away(true);
    });
    await page.waitForFunction(() => window.copies.length === 2);
    await page.evaluate(() => window.away(false));
    copies = await page.copies();
    const saved = JSON.parse(copies[1].json),
      drive = saved.points.find((p) => p.name === "Drive").id;
    assert.equal(saved.days[copies[1].day].ratings[drive], 4);
    assert.equal(
      copies[1].json,
      await page.evaluate(() => localStorage.getItem("align.personal.v1")),
    );
    // Erasing closes a copy of what was there, and an empty app is not saved.
    await page.press("Settings");
    await page.press("Erase all data");
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.away(true), window.away(false)));
    copies = await page.copies();
    assert.equal(copies.length, 3);
    assert.equal(copies[2].seal, true);
    assert.equal(JSON.parse(copies[2].json).points.length, saved.points.length);
    return page;
  },
  "a copy soon after opening": async () => {
    const page = await open(sample(), "Align copies");
    assert.equal((await page.copies()).length, 0);
    await page.waitForFunction(() => window.copies.length === 1, null, {
      timeout: 8000,
    });
    return page;
  },
  "nothing to copy in a new app": async () => {
    const page = await open({ ...initial(), name: "" }, "Align copies");
    await page.waitForTimeout(4600);
    assert.equal((await page.copies()).length, 0);
    return page;
  },
  "a failure says so, and clears": async () => {
    const page = await open(sample(), "Align copies", { failed: true });
    await page.getByText("Automatic backup is not working.").waitFor();
    await page.press("Fix it");
    await page.getByText("Backup is not working").waitFor();
    await page.evaluate(() => (window.away(true), window.away(false)));
    await page.getByText("Backing up by itself").waitFor();
    await page.press("Stop");
    await page.getByRole("button", { name: "Back up automatically" }).waitFor();
    return page;
  },
};
try {
  await Promise.all(
    Object.entries(flows).map(async ([name, run]) => {
      const page = await run();
      assert.deepEqual(page.errors, [], name);
      console.log("✓", name);
    }),
  );
  console.log("Backup flow passed");
} finally {
  await browser.close();
}
