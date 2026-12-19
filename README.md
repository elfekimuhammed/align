# ALIGN

A local-first personal check-in and routine planner. [Download the Android APK](https://github.com/elfekimuhammed/align/releases/tag/latest) or download [the standalone HTML](../../raw/main/builds/ALIGN.html) and open it in a modern browser.

## Getting started

A fresh install asks what to call you (skip it if you like), then greets you by name on **Today**. The app is otherwise empty: **Today** walks you through writing your first tenet, measure, commitment and stack. Open **Library** to manage tenets, measures, commitments and automations. Each measure or commitment can link to several tenets. Nothing is prefilled.

- **Today** records a 1–5 rating for how you handled each measure, including stress. Tap the selected rating again to clear it. Tap the date to review an earlier day.
- **Commitments** can repeat on selected weekdays. Log the actual amount, including zero for a miss. Unlogged days remain unknown. Once you record progress, archive the old commitment and create another to revise the target.
- **Stacks** lets you insert habits between steps and use Earlier or Later to reorder on mobile. Desktop also supports dragging. Durations are estimates and the trigger is a description.
- **Commitments** are a single tap: Done. Each repeats daily, on chosen days, or as a weekly quota ("3× a week"), which stays on Today until the week's count is met. Weeks start on Monday.
- **Stacks** are a single tap too: Done marks the whole routine. Steps are listed for reading, not ticking.
- **Affirmations** (from Today, or Affirm on My tenets) build up on one page: tap anywhere and the next tenet and its affirmation appear below the ones already read. Your persona line from Settings sits at the top.
- **Analysis** reads like a terminal for 7D, 30D, 90D or YTD. The top card shows the weighted average on a segmented meter, coloured by how much each tenet adds, with a tick where the previous period ended. Under it, a breakdown gives each tenet's share of ratings × its average = what it adds. Those parts sum to the average; a measure linked to two tenets is split between them, and unlinked measures count as Other. A focus line names the tenet that needs attention. Then each tenet gets its own card with a meter and a bar per week. A week's score is pulled toward your usual level by five ratings' worth, so a week with two ratings can't outrank a week with six.
- **Done log** (Settings) keeps every Done and Undo on commitments and stacks, from the app or the widget, with the time it happened. It's part of the JSON backup and keeps the latest 2,000 entries.
- **Home-screen widget** (Android): long-press the home screen, Widgets, ALIGN today. It lists today's commitments and stacks with Done buttons. Taps are saved on the phone and applied the next time ALIGN opens; open ALIGN once a day to refresh the list.
- **Today** also shows each habit stack so you can tick off steps without leaving the check-in.
- **Settings** sets your name, picks a colour palette (twelve multi-hue gradients, or Random to get a new one each launch; tap the logo to shuffle), toggles motion and handles backup, restore and erasing all data. Backup JSON is unencrypted. Keep it private. Restore and erase replace current data.

Android and each browser profile keep separate local data. Export before uninstalling or changing devices. Updates to the regular app require its original signing key. Preview installations have separate storage and a temporary signing key. No account, internet permission or cloud sync.

## Development

Use Node 22.12+ and npm. Run `npm ci`, `npm test` and `npm run build`. Tests and browser checks load the sample library in `fixture.js`. Run `npm run dev` on port 5173 and then `node check.mjs` to test the built file in Chromium (set CHROMIUM to its executable path).

For Android, install JDK 21, zip, Android SDK platform 35 and build tools 35. Set ANDROID_JAR to the platform android.jar and BUILD_TOOLS to the absolute build tools directory. Run `android/build.sh`. The script builds a single offline HTML asset and packages it with a native WebView shell in dist/ALIGN.apk. Android 8+ with a current Android System WebView is required. Without ALIGN_KEY and ALIGN_KEY_PASS it signs with a throwaway test key in android/test.p12, which never goes into source control.

### Release builds

`.github/workflows/android.yml` builds the APK on every push to main, or by hand from the Actions tab. Each merge produces an `ALIGN-apk` artifact. The newest main build publishes to the `latest` release when signed with both repository secrets (Settings › Secrets and variables › Actions):

- `ALIGN_KEYSTORE_BASE64`: the PKCS12 keystore, base64-encoded on one line (`base64 -w0 align-release.p12`).
- `ALIGN_KEY_PASSWORD`: its store and key password (alias `align`).

If both secrets are absent, Actions publishes [ALIGN Preview](https://github.com/elfekimuhammed/align/releases/download/preview/ALIGN.apk) under a separate Android package with a fresh certificate per run. Export your preview data before uninstalling a previous preview. The regular app stays untouched. If only one secret is present, the build fails to flag incomplete configuration. Keep a private backup of the original keystore.


## Automations and phone signals (0.2)

In **Library › Automations**, choose **New link**, pick a trigger and choose one stack step or commitment. Asking first is the default. For example, pick Work Wi-Fi detected and Morning routine / Work. For exercise, link checking off Yoga to a scheduled Exercise commitment. Approval records the full target, so use Log actual instead if the activity only covered part of it.

- Rules evaluate today's evidence when the app runs, including on resume. A link created later in the day can match earlier observations. Open the app that day to review or run the rules. There are no overnight backfills of completions.
- A manual stack check can trigger a rule. Linked completions cannot cascade. Partial and existing logs are protected. Skipping or undoing suppresses the same link for the day. Pause or unlink without deleting prior records. Restored links start paused.
- In Android **Settings** inside ALIGN, enter the exact work network name, or leave blank while connected. Enable device Location and allow precise location and notifications. Tap Start again after each grant. A visible service checks the SSID on network changes and approximately every minute while awake. Stop in Settings or in its notification. Restart manually after reboot or termination. SSID matches can be ambiguous. No GPS coordinates or unrelated network names are recorded. Work minutes count intervals with consecutive matches no more than two minutes apart. The work signal covers the day, including if the chosen network changes.
- On Android 9+, allow Usage Access for ALIGN, then enable import. ALIGN reads screen-interactive and keyguard-hidden events for today and up to six prior days. It saves daily estimates, not app names. OS retention, restarts and missed events can undercount. This measures interactive screen time, including the lock screen. Stopping import preserves past history. Enabling it again imports recent days.
- Today shows estimates and lets you correct daily totals. Analysis compares them with ratings. Device-level settings and network names are outside the JSON backup. Daily estimates, corrections, rules and decisions are included. The HTML version supports habit triggers and viewing imported data. Phone sensors require the Android build.

Run `node automation-check.mjs` alongside the other browser test to exercise a simulated native bridge. For screen-event tests compile `android/ScreenTotals.java` and `tests/ScreenTest.java` into a temporary classes directory and run `java -ea -cp <classes> com.elfekimuhammed.align.ScreenTest`.
