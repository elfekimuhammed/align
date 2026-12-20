# ALIGN

A local-first personal check-in and routine planner. [Download the Android APK](https://github.com/elfekimuhammed/align/releases/tag/latest) or download [the standalone HTML](../../raw/main/builds/ALIGN.html) and open it in a modern browser.

## Getting started

A fresh install asks what to call you (skip it if you like), then greets you by name on **Today**. The app is otherwise empty: **Today** walks you through writing your first tenet, measure, commitment and stack. Open **Library** to manage tenets, measures, commitments and automations. Each measure or commitment can link to several tenets. Nothing is prefilled.

- **Today** keeps only what's left. Tapping Done flashes the item, then it moves into a collapsed **Done today** tray, where you can undo it. A weekly quota that's already met also moves there, and you can still log another one ("4 of 3 · extra").
- **Today** records a 1–5 rating for how you handled each measure, including stress. Tap the selected rating again to clear it. Tap the date to review an earlier day. The setup guide steps aside once you have a tenet, a measure and a commitment (stacks are optional), or when you hide it.
- **Commitments** are a single tap: Done. Each repeats daily, on chosen days, or as a weekly quota ("3× a week"). Weeks start on Monday. Give one a time ("Takes about 30 min") and Today adds up what's still planned. Nothing asks you to log minutes.
- **Stacks** chain habits after a trigger, shown as a compact checklist: tap a row to tick it, or Done all. A stack is done when every habit is. Each habit can carry an optional time, and the stack shows its total. + Add habit is always under the list. Edit switches to arrange mode: tap a habit to change it, ↑ ↓ to reorder, Rename or Delete stack.
- **Links between layers.** When you add a habit to a stack you can pick one of your commitments instead of typing a new habit. It then _is_ that commitment: ticking it in the stack marks the commitment done, Done on Today ticks it in the stack, its name and time come from the commitment, and the day's planned time counts it once. A commitment can also **feed a measure** (French feeds Learning); it picks up that measure's tenets, and when you rate the measure on Today you see which of its commitments are done.
- **Planned time**: Today shows how much planned time is left, with a bar for what's done. Set "Day ends at" in Settings (say 10:00 PM) and it tells you when to start ("Start by 8:30 PM") or warns that there's no longer enough time.
- **Affirmations** (from the card on Today) are a run of light posters. Each card picks one of seven templates at random: the words low, high, up the left side or inside a ring, and a soft blurred ribbon, arc, wave or ring of light kept to its own part of the screen so it never crosses the words. The tenet's colour sits in the middle of the light, with two random colours on either side flowing along it, over a random deep ground with moving film grain. The light is drawn with WebGL as a smooth blur of the whole path, so it has no bands or ripples; it sways while you read, and every opening draws new templates and colours. Moving on plays one of four moves at random, never one of the last two: the light pours into its new shape, spreads like ink from where you tapped in a clean circle, blooms into a wash and condenses, or is carried off by a current. A ring is never poured, so it stays a true circle. Tapping again mid-move dissolves what is on screen into the next move. The old words blur away and the new ones arrive letter by letter (word by word in joined scripts such as Arabic), with a screen-reader copy alongside. After the last card, one lists all the tenets above Start check-in. A small Skip tab on the right edge goes straight to the check-in.
- **Analysis** fits on about two screens for 7D, 30D, 90D or YTD, and numbers count up as they appear. The top card shows the weighted average on a segmented meter, coloured by how much each tenet adds, with a tick where the previous period ended; the parts sum to the average. A measure linked to two tenets is split between them, and unlinked measures count as Other. Fewer than seven ratings are marked as an early read. **What helps** opens with a focus line naming the tenet that needs attention, then compares each measure a commitment feeds on days you did it against days you skipped it, once there are three rated days on each side. **Tenets** stand as glowing columns, as tall as their average, with a ▲/▼ for the recent trend and a thin line under each for how much of its commitments you kept. **Measures** share one chart: a smoothed line per measure that shows the trend rather than each day's number, with a legend underneath; tap a name to hide or show its line, and the scale refits to what is left. **Notes** counts good and bad notes, with a green or pink square per day. Last, **Commitments & stacks** is a punch card: a cell per day for each one, lit when done, faint on rest days and after a weekly quota is met. Today doesn't count against you until it's over.
- **Background**: two soft glows in the palette's colours drift slowly behind the see-through cards, under a faint film grain. Picking a rating sends a ripple across the scale.
- **Day dial** on Stacks: a 24-hour ring with each stack at its start time, the planned minutes still left, your bedtime and the current time. Tap **Set time** next to a stack under the dial to place it (× clears it); the stack's editor has the same setting.
- **Tenet colours** stay with the tenet; reordering doesn't swap them.
- **Several times a day.** A daily commitment can be set to 2× or more a day (Times a day in its editor). Today shows "1 of 2 today", each Done counts one session, and − takes one back. Put it in two stacks and each tick closes only its own stack; Done on Today closes the next open one. Planned time counts each session.
- **Notes.** Save as many notes as you like through the day with **+ Good** (green) or **− Bad** (pink); each keeps its time and they stack in order. Tap a note's time to flip good and bad. All notes shows every day's notes, newest day first, and tapping a day opens it.
- **Going back a day.** ‹ and › next to the date step through days.
- **Live colours.** On Random, the gradient crossfades to a new one every 40 seconds while the app is open (tap the logo to shuffle now). The fade runs on the graphics chip, so scrolling stays smooth; touching or scrolling during it finishes it at once. Motion off keeps it still.
- **Page titles** tear apart the moment you tap a tab: thin slices of the letters jump sideways with a colour split, quickly at first and then settling. The title switches first and the page fills in right after, so the glitch never waits on the page. It glitches again once at a random moment every 15 to 20 seconds and stays still in between.
- **Back button** (Android) closes an open dialog first, then steps back through the tabs you visited, then Today; only then does it leave the app.
- **Done log** (Settings) keeps every Done and Undo on commitments and stacks, from the app or the widget, with the time it happened. It's part of the JSON backup and keeps the latest 2,000 entries.
- **Home-screen widgets** (Android): long-press the home screen, Widgets, ALIGN. Taps change the widget at once, are saved on the phone and are applied the next time ALIGN opens. After midnight they clear yesterday's ticks within half an hour; open ALIGN to load the new day. The widgets wear the app's current palette: a dark card lit from two corners, buttons in its gradient, and rings for the tenets on the Board and the 2×2 score widget.
  - **ALIGN board** (4×6, full screen): greeting, this week's score with its change, a ring per tenet and each tenet's week average, planned time left and when to start, Next up with Done, two more open items, the stack in progress as tappable habits, a 1–5 rating for the next unrated measure, and a tenet line.
  - **ALIGN today** (4×3): today's commitments and stacks with Done buttons.
  - **ALIGN next up** (2×1): the next open commitment or stack and a Done button.
  - **ALIGN score** (2×2): this week's score and its change from last week, inside a ring per tenet.
  - **ALIGN rate** (4×1): rate measures 1–5 one after another.
  - **ALIGN stack** (4×2): the stack in progress, a tap ticks one habit.
  - **ALIGN tenet** (2×2): one of your tenets and its line, a different one each day.
- **Settings** sets your name, persona line and optional day end, picks a colour palette (twelve multi-hue gradients, or Random to get a new one each launch; tap the logo to shuffle), toggles motion and handles backup, restore and erasing all data. Motion off stops every animation, including the count-ups. Backup JSON is unencrypted. Keep it private. Restore and erase replace current data.

Android and each browser profile keep separate local data. Export before uninstalling or changing devices. Every build is signed with the same key, so a new APK installs over the old one and keeps your data. No account, internet permission or cloud sync.

## Development

Use Node 22.12+ and npm. Run `npm ci`, `npm test` and `npm run build`. Tests and browser checks load the sample library in `fixture.js`. Run `npm run dev` on port 5173 and then `node check.mjs` to test the built file in Chromium (set CHROMIUM to its executable path).

For Android, install JDK 21, zip, Android SDK platform 35 and build tools 35. Set ANDROID_JAR to the platform android.jar and BUILD_TOOLS to the absolute build tools directory. Run `android/build.sh`. The script builds a single offline HTML asset and packages it with a native WebView shell in dist/ALIGN.apk. Android 8+ with a current Android System WebView is required. Without ALIGN_KEY and ALIGN_KEY_PASS it signs with a throwaway test key in android/test.p12, which never goes into source control.

### Speed

The page thread is kept free for taps and scrolling:

- The flowing dot field behind the title draws in a worker thread (OffscreenCanvas), with each dot's sines precomputed. Browsers without OffscreenCanvas, or where the worker fails, draw it on the page thread. `motion-check.mjs` checks that it animates off the page thread and stops when scrolled away or still.
- Moving gradients on bars slide a painted layer with `transform`, which the graphics chip runs without repainting. Gradient text drifts once when its page appears, then rests.
- The affirmation light renders at about a quarter of the screen's pixels, then a second pass scales it up with a smooth filter and adds grain at full resolution. Shaders compile in the background, nothing allocates per frame, it draws at most about 60 frames a second while resting, renders fewer pixels if frames run late, and pauses when the page is hidden. Without WebGL the posters show a still gradient.
- A palette change is one view transition: one restyle, then a crossfade of two snapshots.
- Visited pages stay mounted but hidden (`display: none`), and Library, Stacks and Analysis are built ahead in idle time, so a tab switch shows a page that already exists.

### Release builds

`.github/workflows/android.yml` builds the APK on every push to main, or by hand from the Actions tab. Each merge produces an `ALIGN-apk` artifact, and the newest main build is published to the [latest release](https://github.com/elfekimuhammed/align/releases/download/latest/ALIGN.apk).

Builds are signed with `android/align.p12` (password `android`), which is kept in the repo on purpose: anyone can build an update, and this app holds no secrets worth protecting. To use a private key instead, set the repository secrets `ALIGN_KEYSTORE_BASE64` (the keystore, base64) and `ALIGN_KEY_PASSWORD`; an APK signed with a different key will not install over one signed with this key.

## How the pieces fit

- **Tenets** are why. **Measures** are how a day felt, rated 1–5 (Energy, Focus, Stress, Happiness), each linked to tenets. **Commitments** are what you do; a commitment can feed measures, and it then takes their tenets, so the link is set once. **Stacks** are routines of habits; a habit can be one of your commitments.
- Analysis shows each tenet's average rating and, beside it, how much of its commitments you kept.
- A stack runs every day unless given weekdays. A commitment can also be a habit in a stack; on Today it is listed among commitments and inside the stack, and ticking it in either place ticks both.
- A "times a week" commitment is planned on the days you do it. In What helps, rest days after the weekly quota is met don't count as skipped.
- The day turns over at 4 am, so a rating or tick after midnight lands on the day you are still living. Widgets follow the same rule.

## Automations and phone signals (0.2)

In **Library › Automations**, choose **New link**, pick a trigger and choose one stack step or commitment. Asking first is the default. For example, pick Work Wi-Fi detected and Morning routine / Work. For exercise, link checking off Yoga to a scheduled Exercise commitment. Approval records the full target, so use Log actual instead if the activity only covered part of it.

- Rules evaluate today's evidence when the app runs, including on resume. A link created later in the day can match earlier observations. Open the app that day to review or run the rules. There are no overnight backfills of completions.
- A manual stack check can trigger a rule. Linked completions cannot cascade. Partial and existing logs are protected. Skipping or undoing suppresses the same link for the day. Pause or unlink without deleting prior records. Restored links start paused.
- In Android **Settings** inside ALIGN, enter the exact work network name, or leave blank while connected. Enable device Location and allow precise location and notifications. Tap Start again after each grant. A visible service checks the SSID on network changes and about every 15 minutes while awake. Stop in Settings or in its notification. Restart manually after reboot or termination. SSID matches can be ambiguous. No GPS coordinates or unrelated network names are recorded. Work minutes count from one check at work to the next, up to 16 minutes apart, so time is credited until the network drops. The work signal covers the day, including if the chosen network changes.
- On Android 9+, allow Usage Access for ALIGN, then enable import. ALIGN reads screen-interactive and keyguard-hidden events for today and up to six prior days. It saves daily estimates, not app names. OS retention, restarts and missed events can undercount. This measures interactive screen time, including the lock screen. Stopping import preserves past history. Enabling it again imports recent days.
- **Work Wi-Fi detected** and **Phone unlocked** can carry a time window, such as the first unlock between 6:00 and 8:00 marking Wake up done. The first unlock inside the window counts, even after an unlock earlier in the night. Windows may run past midnight.
- Links set to ask first also appear on the Board widget and the 4×1 **ALIGN check** widget as a question with Yes and Skip. The answer is applied the next time ALIGN opens, with a receipt marked "on widget".
- Battery: the Work Wi-Fi service is the only part that runs in the background. Screen time and unlocks come from Android's own usage history, read when ALIGN opens; widgets refresh about every 30 minutes. Rules run only while the app is open.
- Today shows estimates and lets you correct daily totals. Analysis compares them with ratings. Device-level settings and network names are outside the JSON backup. Daily estimates, corrections, rules and decisions are included. The HTML version supports habit triggers and viewing imported data. Phone sensors require the Android build.

Run `node automation-check.mjs` alongside the other browser test to exercise a simulated native bridge. For screen-event tests compile `android/ScreenTotals.java` and `tests/ScreenTest.java` into a temporary classes directory and run `java -ea -cp <classes> com.elfekimuhammed.align.ScreenTest`.
