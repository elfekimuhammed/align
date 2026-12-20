package com.elfekimuhammed.align;

import android.app.*;
import android.app.usage.*;
import android.content.*;
import android.os.*;
import java.time.*;
import org.json.*;

final class Signals {
    @SuppressWarnings("deprecation")
    static boolean access(Context c) {
        return Build.VERSION.SDK_INT >= 28 && c.getSystemService(AppOpsManager.class)
            .checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.getPackageName())
            == AppOpsManager.MODE_ALLOWED;
    }

    static JSONObject snapshot(Context c, boolean sync) throws JSONException {
        SharedPreferences p = WorkMonitor.prefs(c);
        JSONObject result = new JSONObject();
        boolean enabled = p.getBoolean("screen", false);
        boolean allowed = access(c);
        result.put("supported", Build.VERSION.SDK_INT >= 28);
        result.put("screen", enabled).put("access", allowed);
        result.put("network", p.getString("work", ""));
        result.put("running", WorkMonitor.running).put("status", WorkMonitor.status);
        if (!sync) return result;
        JSONObject days = new JSONObject();
        ZoneId zone = ZoneId.systemDefault();
        long now = System.currentTimeMillis();
        LocalDate today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
        ScreenTotals totals = new ScreenTotals(zone);
        if (enabled && allowed) {
            long from = today.minusDays(6).atStartOfDay(zone).toInstant().toEpochMilli();
            UsageEvents events = c.getSystemService(UsageStatsManager.class).queryEvents(from, now);
            UsageEvents.Event e = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(e);
                if (e.getTimeStamp() >= from && e.getTimeStamp() <= now)
                    totals.accept(e.getEventType(), e.getTimeStamp());
            }
            if (c.getSystemService(PowerManager.class).isInteractive()) totals.close(now);
        }
        for (int i = 0; i < 90; i++) {
            LocalDate d = today.minusDays(i);
            JSONObject row = new JSONObject();
            if (p.contains("first:" + d)) {
                row.put("first", p.getLong("first:" + d, 0)).put("last", p.getLong("last:" + d, 0));
                row.put("work", p.getLong("work:" + d, 0) / 60000);
            }
            if (totals.duration.containsKey(d)) row.put("screen", totals.duration.get(d) / 60000);
            if (totals.unlocks.containsKey(d)) row.put("unlocks", totals.unlocks.get(d));
            if (row.length() > 0) days.put(d.toString(), row);
        }
        // Unlock times for today and yesterday only; never stored in the app.
        JSONObject times = new JSONObject();
        for (int i = 0; i < 2; i++) {
            LocalDate d = today.minusDays(i);
            if (totals.unlockTimes.containsKey(d)) times.put(d.toString(), new JSONArray(totals.unlockTimes.get(d)));
        }
        result.put("unlockTimes", times);
        return result.put("days", days);
    }

    // Today's unlock minutes, read from Android's usage log, for the widgets.
    // Empty unless screen time is on in ALIGN and usage access is granted.
    static java.util.List<Integer> unlocksToday(Context c) {
        java.util.List<Integer> out = new java.util.ArrayList<>();
        try {
            if (!WorkMonitor.prefs(c).getBoolean("screen", false) || !access(c)) return out;
            ZoneId zone = ZoneId.systemDefault();
            long now = System.currentTimeMillis();
            long from = LocalDate.now(zone).atStartOfDay(zone).toInstant().toEpochMilli();
            UsageEvents events = c.getSystemService(UsageStatsManager.class).queryEvents(from, now);
            UsageEvents.Event e = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(e);
                if (e.getEventType() != ScreenTotals.UNLOCK) continue;
                LocalTime t = Instant.ofEpochMilli(e.getTimeStamp()).atZone(zone).toLocalTime();
                out.add(t.getHour() * 60 + t.getMinute());
            }
        } catch (RuntimeException ignored) { }
        return out;
    }
}
