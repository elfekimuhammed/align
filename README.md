# ALIGN

A local-first personal check-in and routine planner. [Download the test APK](../../raw/main/builds/ALIGN.apk) or download [the standalone HTML](../../raw/main/builds/ALIGN.html) and open it in a modern browser.

## Getting started

Open **Library** to create tenets, measures and commitments. Each measure or commitment can link to several tenets. The four example tenets and prompts are editable. No history is prefilled.

- **Today** records a 1–5 rating for how you handled each measure, including stress. Tap the selected rating again to clear it. Tap the date to review an earlier day.
- **Commitments** can repeat on selected weekdays. Log the actual amount, including zero for a miss. Unlogged days remain unknown. Once you record progress, archive the old commitment and create another to revise the target.
- **Stacks** lets you insert habits between steps and use Earlier or Later to reorder on mobile. Desktop also supports dragging. Durations are estimates and the trigger is a description.
- **Analysis** filters by tenet and compares equal periods. Skips and blank days have no score. Each rating counts once. Trends require three ratings per period. Shared patterns compare explicitly logged outcomes with same-day ratings and require three observations per group. Current links apply to historical filters.
- **Settings** changes accent and motion and handles backup and restore. Backup JSON is unencrypted. Keep it private. Restore replaces current data.

Android and each browser profile keep separate local data. Export before uninstalling or changing devices. The Android build uses a local test signing key which is excluded from source control. A build signed with a different key will need a fresh install. No account, network permission, background tracking or cloud sync.

## Development

Use Node 22.12+ and npm. Run `npm ci`, `npm test` and `npm run build`. Run `npm run dev` on port 5173 and then `node check.mjs` to test the built file in Chromium (set CHROMIUM to its executable path).

For Android, install JDK 21, zip, Android SDK platform 35 and build tools 35. Set ANDROID_JAR to the platform android.jar and BUILD_TOOLS to the absolute build tools directory. Run `android/build.sh`. The script builds a single offline HTML asset and packages it with a native WebView shell in dist/ALIGN.apk. Android 8+ with a current Android System WebView is required. The script produces a test build only. Keep the generated android/test.p12 private and reuse it for upgrades.
