package com.elfekimuhammed.align;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

// Home-screen widget: today's commitments and stacks with one-tap Done.
// The app writes today's list here; taps are queued for the app to apply.
public class AlignWidget extends AppWidgetProvider {
    static final int ROWS = 6;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("align_widget", Context.MODE_PRIVATE);
    }

    static int id(Context c, String name) {
        return c.getResources().getIdentifier(name, "id", c.getPackageName());
    }

    static synchronized void save(Context c, String json) {
        prefs(c).edit().putString("state", json).apply();
        refresh(c);
    }

    static synchronized String take(Context c) {
        String queue = prefs(c).getString("queue", "[]");
        prefs(c).edit().remove("queue").apply();
        return queue;
    }

    // Until 4 am it is still yesterday, as in the app.
    static String today() {
        return java.time.LocalDateTime.now().minusHours(4).toLocalDate().toString();
    }

    static void refresh(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, AlignWidget.class));
        if (ids.length > 0) mgr.updateAppWidget(ids, views(c));
        Widgets.refreshAll(c);
    }

    static String duration(int m) {
        int h = m / 60, r = m % 60;
        return h == 0 ? r + " min" : r == 0 ? h + " h" : h + " h " + r + " min";
    }

    static RemoteViews views(Context c) {
        String pkg = c.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, c.getResources().getIdentifier("align_widget", "layout", pkg));
        Intent open = c.getPackageManager().getLaunchIntentForPackage(pkg);
        if (open != null)
            rv.setOnClickPendingIntent(id(c, "head"), PendingIntent.getActivity(c, 100, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        JSONArray items = new JSONArray();
        boolean stale = true;
        JSONObject state = new JSONObject();
        try {
            state = new JSONObject(prefs(c).getString("state", "{}"));
            items = state.optJSONArray("items");
            if (items == null) items = new JSONArray();
            stale = !today().equals(state.optString("day"));
        } catch (Exception ignored) { }
        int done = 0;
        for (int i = 0; i < items.length(); i++) if (items.optJSONObject(i).optBoolean("done")) done++;
        rv.setTextViewText(id(c, "title"), items.length() == 0 ? "" :
            stale ? "Open to refresh" : done + " of " + items.length() + " done");
        rv.setViewVisibility(id(c, "empty"), items.length() == 0 ? View.VISIBLE : View.GONE);
        Widgets.card(c, rv, state);
        int btnOn = Widgets.skin(c, state, "widget_btn"),
            btnOff = c.getResources().getIdentifier("widget_btn_done", "drawable", pkg);
        for (int i = 0; i < ROWS; i++) {
            JSONObject item = i < items.length() ? items.optJSONObject(i) : null;
            rv.setViewVisibility(id(c, "row" + i), item == null ? View.GONE : View.VISIBLE);
            if (item == null) continue;
            boolean isDone = item.optBoolean("done") && !stale;
            String sub = item.has("per")
                ? item.optInt("count") + " of " + item.optInt("per") + " this week"
                : "s".equals(item.optString("k")) ? item.optString("steps") : "Today";
            int mins = item.optInt("mins");
            if (mins > 0) sub = (sub.isEmpty() ? "" : sub + " \u00b7 ") + duration(mins);
            rv.setTextViewText(id(c, "name" + i), item.optString("name"));
            rv.setTextViewText(id(c, "sub" + i), sub);
            rv.setTextViewText(id(c, "btn" + i), isDone ? "\u2713 Done" : "Done");
            rv.setTextColor(id(c, "btn" + i), isDone ? 0xFF7D8799 : 0xFF05070B);
            rv.setInt(id(c, "btn" + i), "setBackgroundResource", isDone ? btnOff : btnOn);
            Intent tap = new Intent(c, WidgetTap.class).putExtra("i", i).putExtra("id", item.optString("id"));
            rv.setOnClickPendingIntent(id(c, "btn" + i), PendingIntent.getBroadcast(c, i, tap,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        return rv;
    }

    // Toggle one row: update the widget at once and queue the change.
    static synchronized void toggle(Context c, int i, String expectedId) {
        try {
            SharedPreferences p = prefs(c);
            JSONObject state = new JSONObject(p.getString("state", "{}"));
            JSONArray items = state.optJSONArray("items");
            if (items != null && i < 0)
                for (int j = 0; j < items.length(); j++)
                    if (items.getJSONObject(j).optString("id").equals(expectedId)) i = j;
            if (items == null || i < 0 || i >= items.length()) return;
            JSONObject item = items.getJSONObject(i);
            if (!item.optString("id").equals(expectedId)) return;
            String day = today();
            boolean stale = !day.equals(state.optString("day"));
            boolean next = stale || !item.optBoolean("done");
            if (item.has("per")) item.put("count", Math.max(0, item.optInt("count") + (next ? 1 : -1)));
            item.put("done", next);
            if (stale) {
                for (int j = 0; j < items.length(); j++) if (j != i) items.getJSONObject(j).put("done", false);
                state.put("day", day);
            }
            JSONArray queue = new JSONArray(p.getString("queue", "[]"));
            queue.put(new JSONObject().put("k", item.optString("k")).put("id", item.optString("id"))
                .put("day", day).put("done", next).put("t", System.currentTimeMillis()));
            p.edit().putString("state", state.toString()).putString("queue", queue.toString()).apply();
        } catch (Exception ignored) { }
        refresh(c);
    }

    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        mgr.updateAppWidget(ids, views(c));
    }
}
