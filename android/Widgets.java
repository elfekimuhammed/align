package com.elfekimuhammed.align;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

// The home-screen widgets other than the Today list (AlignWidget): Board,
// Next up, Score, Rate, Stack and Tenet. They all read the state the app
// writes, change it at once when tapped, and queue the tap for the app.
public class Widgets {
    static final int INK = 0xFFE9EEF7, MUT = 0xFF7D8799, DIM = 0xFF56627A, ACC = 0xFF5EF6FF,
        DARK = 0xFF05070B, OFF = 0xFF1A2232, GOOD = 0xFF5EF0A0, BAD = 0xFFFF7EB6;

    static final Class<?>[] KINDS = {
        BoardWidget.class, NextWidget.class, ScoreWidget.class,
        RateWidget.class, StackWidget.class, TenetWidget.class, CheckWidget.class,
    };

    static int id(Context c, String name) {
        return c.getResources().getIdentifier(name, "id", c.getPackageName());
    }

    static int res(Context c, String type, String name) {
        return c.getResources().getIdentifier(name, type, c.getPackageName());
    }

    // The saved state, with today's marks cleared when it is from an earlier day.
    static JSONObject state(Context c) {
        JSONObject s;
        try {
            s = new JSONObject(AlignWidget.prefs(c).getString("state", "{}"));
        } catch (Exception e) {
            s = new JSONObject();
        }
        if (s.has("day") && !AlignWidget.today().equals(s.optString("day"))) {
            try {
                s.put("stale", true);
                JSONArray items = s.optJSONArray("items");
                for (int i = 0; items != null && i < items.length(); i++) items.getJSONObject(i).put("done", false);
                JSONArray rates = s.optJSONArray("rates");
                for (int i = 0; rates != null && i < rates.length(); i++) rates.getJSONObject(i).put("v", 0);
                JSONObject stack = s.optJSONObject("stack");
                JSONArray steps = stack == null ? null : stack.optJSONArray("steps");
                for (int i = 0; steps != null && i < steps.length(); i++) steps.getJSONObject(i).put("done", false);
                // Yesterday's answers and ready flags don't carry over.
                JSONArray asks = s.optJSONArray("asks");
                for (int i = 0; asks != null && i < asks.length(); i++) {
                    asks.getJSONObject(i).remove("answer");
                    asks.getJSONObject(i).put("ready", false);
                }
            } catch (Exception ignored) { }
        }
        return s;
    }

    static void refreshAll(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        for (Class<?> k : KINDS) {
            int[] ids = mgr.getAppWidgetIds(new ComponentName(c, k));
            if (ids.length > 0) update(c, mgr, ids, k);
        }
    }

    static void update(Context c, AppWidgetManager mgr, int[] ids, Class<?> kind) {
        JSONObject s = state(c);
        RemoteViews rv;
        if (kind == BoardWidget.class) rv = board(c, s);
        else if (kind == NextWidget.class) rv = next(c, s);
        else if (kind == ScoreWidget.class) rv = score(c, s);
        else if (kind == RateWidget.class) rv = rate(c, s);
        else if (kind == StackWidget.class) rv = stack(c, s);
        else if (kind == CheckWidget.class) rv = check(c, s);
        else rv = tenet(c, s);
        mgr.updateAppWidget(ids, rv);
    }

    // ---------- taps ----------

    static PendingIntent tap(Context c, int code, String op, String a, String b, int v) {
        Intent i = new Intent(c, WidgetTap.class).putExtra("op", op).putExtra("id", a)
            .putExtra("stack", b).putExtra("v", v);
        return PendingIntent.getBroadcast(c, code, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent open(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        return i == null ? null : PendingIntent.getActivity(c, 900, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static int code(String op, String a, int v) {
        return (op + ":" + a + ":" + v).hashCode() & 0x7fffffff;
    }

    static void bindItem(Context c, RemoteViews rv, String btn, JSONObject item) {
        String iid = item.optString("id");
        rv.setOnClickPendingIntent(id(c, btn), tap(c, code("item", iid, 0), "item", iid, null, 0));
    }

    static void bindRate(Context c, RemoteViews rv, String prefix, JSONObject m) {
        String mid = m.optString("id");
        int picked = m.optInt("v");
        for (int v = 1; v <= 5; v++) {
            int b = id(c, prefix + v);
            rv.setOnClickPendingIntent(b, tap(c, code("rate", mid, v), "rate", mid, null, v));
            rv.setInt(b, "setBackgroundResource", res(c, "drawable", v == picked ? "widget_pick" : "widget_line"));
            rv.setTextColor(b, v == picked ? DARK : INK);
        }
    }

    // A rating: store it, so the widget moves on to the next measure.
    static synchronized void rateTap(Context c, String mid, int v) {
        try {
            JSONObject s = fresh(c);
            JSONArray rates = s.optJSONArray("rates");
            for (int i = 0; rates != null && i < rates.length(); i++)
                if (rates.getJSONObject(i).optString("id").equals(mid)) rates.getJSONObject(i).put("v", v);
            queue(c, s, new JSONObject().put("k", "r").put("id", mid).put("v", v));
        } catch (Exception ignored) { }
        AlignWidget.refresh(c);
    }

    // ---------- questions from ask-first links ----------

    static int minutes(String hhmm) {
        try {
            return Integer.parseInt(hhmm.substring(0, 2)) * 60 + Integer.parseInt(hhmm.substring(3, 5));
        } catch (RuntimeException e) {
            return -1;
        }
    }

    static boolean inWindow(int m, JSONObject a) {
        int from = minutes(a.optString("from")), to = minutes(a.optString("to"));
        if (from < 0 || to < 0) return true;
        return from <= to ? m >= from && m <= to : m >= from || m <= to;
    }

    static String clock(int m) {
        return java.time.LocalTime.of(m / 60, m % 60).format(
            java.time.format.DateTimeFormatter.ofLocalizedTime(java.time.format.FormatStyle.SHORT));
    }

    // The first question to show: a link the app found ready, or a phone
    // unlock / work Wi-Fi link whose moment the widget finds itself. Reading
    // the unlock log is one quick query, only when a widget refreshes.
    static JSONObject ask(Context c, JSONObject s) {
        JSONArray asks = s.optJSONArray("asks");
        java.util.List<Integer> unlocks = null;
        for (int i = 0; asks != null && i < asks.length(); i++) {
            JSONObject a = asks.optJSONObject(i);
            if (a == null || a.has("answer")) continue;
            String src = a.optString("source"), why = null;
            if ("wake".equals(src)) {
                if (unlocks == null) unlocks = Signals.unlocksToday(c);
                for (int m : unlocks) if (inWindow(m, a)) { why = "Phone unlocked at " + clock(m); break; }
            } else if ("first".equals(src)) {
                long t = WorkMonitor.prefs(c).getLong("first:" + java.time.LocalDate.now(), 0);
                if (t > 0) {
                    java.time.LocalTime lt = java.time.Instant.ofEpochMilli(t).atZone(java.time.ZoneId.systemDefault()).toLocalTime();
                    int m = lt.getHour() * 60 + lt.getMinute();
                    if (inWindow(m, a)) why = "Work Wi-Fi at " + clock(m);
                }
            }
            if (why == null && a.optBoolean("ready")) why = a.optString("reason");
            if (why == null) continue;
            try {
                return new JSONObject(a.toString()).put("why", why);
            } catch (Exception e) {
                return null;
            }
        }
        return null;
    }

    static void bindAsk(Context c, RemoteViews rv, String yes, String skip, JSONObject a) {
        String aid = a.optString("id"), why = a.optString("why");
        Intent y = new Intent(c, WidgetTap.class).putExtra("op", "ask").putExtra("id", aid).putExtra("v", 1).putExtra("why", why);
        Intent n = new Intent(c, WidgetTap.class).putExtra("op", "ask").putExtra("id", aid).putExtra("v", 0).putExtra("why", why);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        rv.setOnClickPendingIntent(id(c, yes), PendingIntent.getBroadcast(c, code("ask", aid, 1), y, flags));
        rv.setOnClickPendingIntent(id(c, skip), PendingIntent.getBroadcast(c, code("ask", aid, 0), n, flags));
    }

    static synchronized void askTap(Context c, String aid, boolean yes, String why) {
        try {
            JSONObject s = fresh(c);
            JSONArray asks = s.optJSONArray("asks");
            for (int i = 0; asks != null && i < asks.length(); i++) {
                JSONObject a = asks.getJSONObject(i);
                if (!a.optString("id").equals(aid)) continue;
                a.put("answer", yes ? "yes" : "skip");
                queue(c, s, new JSONObject().put("k", "a").put("id", aid).put("yes", yes)
                    .put("reason", why == null ? "" : why));
            }
        } catch (Exception ignored) { }
        AlignWidget.refresh(c);
    }

    static synchronized void stepTap(Context c, String stackId, String stepId) {
        try {
            JSONObject s = fresh(c);
            JSONObject stack = s.optJSONObject("stack");
            if (stack == null || !stack.optString("id").equals(stackId)) return;
            JSONArray steps = stack.optJSONArray("steps");
            for (int i = 0; steps != null && i < steps.length(); i++) {
                JSONObject x = steps.getJSONObject(i);
                if (!x.optString("id").equals(stepId)) continue;
                boolean next = !x.optBoolean("done");
                x.put("done", next);
                queue(c, s, new JSONObject().put("k", "t").put("id", stepId).put("stack", stackId).put("done", next));
            }
        } catch (Exception ignored) { }
        AlignWidget.refresh(c);
    }

    // The state, with an earlier day's marks cleared and today's date set.
    static JSONObject fresh(Context c) throws Exception {
        JSONObject s = state(c);
        s.remove("stale");
        s.put("day", AlignWidget.today());
        return s;
    }

    static void queue(Context c, JSONObject s, JSONObject e) throws Exception {
        SharedPreferences p = AlignWidget.prefs(c);
        JSONArray q = new JSONArray(p.getString("queue", "[]"));
        q.put(e.put("day", AlignWidget.today()).put("t", System.currentTimeMillis()));
        p.edit().putString("state", s.toString()).putString("queue", q.toString()).apply();
    }

    // ---------- pieces ----------

    static JSONObject firstOpen(JSONObject s, int skip) {
        JSONArray items = s.optJSONArray("items");
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject x = items.optJSONObject(i);
            if (x != null && !x.optBoolean("done") && skip-- <= 0) return x;
        }
        return null;
    }

    static JSONObject nextRate(JSONObject s) {
        JSONArray rates = s.optJSONArray("rates");
        for (int i = 0; rates != null && i < rates.length(); i++)
            if (rates.optJSONObject(i).optInt("v") == 0) return rates.optJSONObject(i);
        return null;
    }

    static int rated(JSONObject s) {
        JSONArray rates = s.optJSONArray("rates");
        int n = 0;
        for (int i = 0; rates != null && i < rates.length(); i++) if (rates.optJSONObject(i).optInt("v") > 0) n++;
        return n;
    }

    static int count(JSONObject s, String key) {
        JSONArray a = s.optJSONArray(key);
        return a == null ? 0 : a.length();
    }

    static int color(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    static String sub(JSONObject item) {
        String t = item.has("per") ? item.optInt("count") + " of " + item.optInt("per") + " this week"
            : "s".equals(item.optString("k")) ? "stack" : "today";
        int m = item.optInt("mins");
        return m > 0 ? t + " \u00b7 " + AlignWidget.duration(m) : t;
    }

    static String num(double v) {
        return String.format(java.util.Locale.US, "%.2f", v);
    }

    // Segments lit up to the week's score, coloured by tenet in turn.
    static void segments(Context c, RemoteViews rv, String prefix, int n, JSONObject s) {
        JSONObject sc = s.optJSONObject("score");
        double week = sc == null ? Double.NaN : sc.optDouble("week", Double.NaN);
        JSONArray ts = sc == null ? null : sc.optJSONArray("tenets");
        int lit = Double.isNaN(week) ? 0 : (int) Math.round(week / 5 * n);
        int k = ts == null ? 0 : ts.length();
        for (int i = 0; i < n; i++) {
            int col = OFF;
            if (i < lit) col = k == 0 ? ACC : color(ts.optJSONObject(Math.min(k - 1, i * k / Math.max(1, lit))).optString("color"), ACC);
            rv.setInt(id(c, prefix + i), "setBackgroundColor", col);
        }
    }

    // ---------- widgets ----------

    static RemoteViews board(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_board"));
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "b_head"), open);
        boolean empty = !s.has("day");
        rv.setViewVisibility(id(c, "b_empty"), empty ? View.VISIBLE : View.GONE);
        java.time.LocalDate d = java.time.LocalDate.parse(AlignWidget.today());
        String date = d.getDayOfWeek().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.getDefault())
            + " " + d.getDayOfMonth() + " " + d.getMonth().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.getDefault());
        rv.setTextViewText(id(c, "b_date"), (date + " \u00b7 ALIGN").toUpperCase());
        int h = java.time.LocalTime.now().getHour();
        String name = s.optString("name");
        rv.setTextViewText(id(c, "b_greet"), (h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening")
            + (name.isEmpty() ? "." : ", " + name + "."));
        JSONObject sc = s.optJSONObject("score");
        double week = sc == null ? Double.NaN : sc.optDouble("week", Double.NaN),
            delta = sc == null ? Double.NaN : sc.optDouble("delta", Double.NaN);
        rv.setTextViewText(id(c, "b_week"), Double.isNaN(week) ? "" : "WEEK " + num(week)
            + (Double.isNaN(delta) ? "" : (delta >= 0 ? "  \u25b2 " : "  \u25bc ") + num(Math.abs(delta))));
        JSONObject q = ask(c, s);
        rv.setViewVisibility(id(c, "b_ask"), q == null ? View.GONE : View.VISIBLE);
        if (q != null) {
            rv.setTextViewText(id(c, "b_aw"), q.optString("why").toUpperCase());
            rv.setTextViewText(id(c, "b_an"), q.optString("name") + " done?");
            bindAsk(c, rv, "b_ay", "b_ax", q);
        }
        segments(c, rv, "b_s", 20, s);
        JSONArray ts = sc == null ? null : sc.optJSONArray("tenets");
        for (int i = 0; i < 4; i++) {
            JSONObject t = ts != null && i < ts.length() ? ts.optJSONObject(i) : null;
            rv.setViewVisibility(id(c, "b_t" + i), t == null ? View.INVISIBLE : View.VISIBLE);
            if (t == null) continue;
            rv.setInt(id(c, "b_td" + i), "setBackgroundColor", color(t.optString("color"), ACC));
            rv.setTextViewText(id(c, "b_tn" + i), t.optString("name").toUpperCase());
            double m = t.optDouble("mean", Double.NaN);
            rv.setTextViewText(id(c, "b_tv" + i), Double.isNaN(m) ? "\u2014" : String.format(java.util.Locale.US, "%.1f", m));
        }
        rv.setViewVisibility(id(c, "b_tenets"), ts == null || ts.length() == 0 ? View.GONE : View.VISIBLE);
        JSONObject plan = s.optJSONObject("plan");
        int left = plan == null ? 0 : plan.optInt("left");
        String start = plan == null ? "" : plan.optString("startBy");
        rv.setTextViewText(id(c, "b_plan"), left > 0 ? "~" + AlignWidget.duration(left) + " planned" : "Nothing planned left");
        rv.setTextViewText(id(c, "b_start"), start.isEmpty() || s.has("stale") ? "" : "START BY " + start.toUpperCase());
        // Next up, then two more open items.
        JSONObject nx = firstOpen(s, 0);
        rv.setViewVisibility(id(c, "b_next"), empty ? View.GONE : View.VISIBLE);
        if (nx == null) {
            rv.setTextViewText(id(c, "b_nn"), count(s, "items") == 0 ? "Nothing due" : "All done");
            rv.setTextViewText(id(c, "b_ns"), "");
            rv.setViewVisibility(id(c, "b_nd"), View.GONE);
        } else {
            rv.setTextViewText(id(c, "b_nn"), nx.optString("name"));
            rv.setTextViewText(id(c, "b_ns"), sub(nx).toUpperCase());
            rv.setViewVisibility(id(c, "b_nd"), View.VISIBLE);
            bindItem(c, rv, "b_nd", nx);
        }
        for (int i = 0; i < 2; i++) {
            JSONObject o = firstOpen(s, i + 1);
            rv.setViewVisibility(id(c, "b_o" + i), o == null ? View.GONE : View.VISIBLE);
            if (o == null) continue;
            rv.setTextViewText(id(c, "b_on" + i), o.optString("name"));
            int m = o.optInt("mins");
            rv.setTextViewText(id(c, "b_os" + i), o.has("per") ? o.optInt("count") + "/" + o.optInt("per")
                : m > 0 ? m + "M" : "");
            bindItem(c, rv, "b_ob" + i, o);
        }
        // The stack in progress: a chip per habit, tap to tick.
        JSONObject st = s.optJSONObject("stack");
        JSONArray steps = st == null ? null : st.optJSONArray("steps");
        rv.setViewVisibility(id(c, "b_stack"), steps == null || steps.length() == 0 ? View.GONE : View.VISIBLE);
        if (steps != null) {
            int done = 0, mins = 0, now = -1;
            for (int i = 0; i < steps.length(); i++) {
                JSONObject x = steps.optJSONObject(i);
                if (x.optBoolean("done")) done++;
                else if (now < 0) now = i;
                mins += x.optInt("mins");
            }
            rv.setTextViewText(id(c, "b_sn"), (st.optString("name") + " \u00b7 " + done + " of " + steps.length()).toUpperCase());
            rv.setTextViewText(id(c, "b_sm"), mins > 0 ? "~" + mins + " MIN" : "");
            for (int i = 0; i < 4; i++) {
                int cid = id(c, "b_c" + i);
                JSONObject x = i < steps.length() ? steps.optJSONObject(i) : null;
                rv.setViewVisibility(cid, x == null ? View.INVISIBLE : View.VISIBLE);
                if (x == null) continue;
                boolean on = x.optBoolean("done");
                rv.setTextViewText(cid, (on ? "\u2713 " : "") + x.optString("name"));
                rv.setTextColor(cid, on ? MUT : INK);
                rv.setInt(cid, "setBackgroundResource", res(c, "drawable", on ? "widget_chip_on" : i == now ? "widget_chip_now" : "widget_chip"));
                String xid = x.optString("id"), sid = st.optString("id");
                rv.setOnClickPendingIntent(cid, tap(c, code("step", xid, 0), "step", xid, sid, 0));
            }
        }
        // Rate the next unrated measure.
        JSONObject m = nextRate(s);
        rv.setViewVisibility(id(c, "b_rate"), m == null ? View.GONE : View.VISIBLE);
        if (m != null) {
            rv.setTextViewText(id(c, "b_q"), "How was your " + m.optString("name") + "?");
            rv.setTextViewText(id(c, "b_qn"), rated(s) + " OF " + count(s, "rates") + " RATED");
            bindRate(c, rv, "b_v", m);
        }
        JSONObject t = s.optJSONObject("tenet");
        rv.setViewVisibility(id(c, "b_tenet"), t == null ? View.GONE : View.VISIBLE);
        if (t != null) rv.setTextViewText(id(c, "b_tenet"), t.optString("name") + " \u00b7 " + t.optString("text"));
        return rv;
    }

    static RemoteViews next(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_next"));
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        JSONObject nx = firstOpen(s, 0);
        if (nx == null) {
            rv.setTextViewText(id(c, "n_name"), !s.has("day") ? "Open ALIGN" : count(s, "items") == 0 ? "Nothing due" : "All done \u2713");
            rv.setViewVisibility(id(c, "n_done"), View.GONE);
        } else {
            rv.setTextViewText(id(c, "n_name"), nx.optString("name"));
            rv.setViewVisibility(id(c, "n_done"), View.VISIBLE);
            bindItem(c, rv, "n_done", nx);
        }
        return rv;
    }

    static RemoteViews score(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_score"));
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        JSONObject sc = s.optJSONObject("score");
        double week = sc == null ? Double.NaN : sc.optDouble("week", Double.NaN),
            delta = sc == null ? Double.NaN : sc.optDouble("delta", Double.NaN);
        rv.setTextViewText(id(c, "s_num"), Double.isNaN(week) ? "\u2014" : num(week));
        rv.setTextViewText(id(c, "s_delta"), Double.isNaN(delta) ? "" : (delta >= 0 ? "\u25b2 " : "\u25bc ") + num(Math.abs(delta)));
        rv.setTextColor(id(c, "s_delta"), !Double.isNaN(delta) && delta < 0 ? BAD : GOOD);
        segments(c, rv, "s_s", 12, s);
        JSONObject f = sc == null ? null : sc.optJSONObject("focus");
        rv.setTextViewText(id(c, "s_focus"), f == null ? "" : "FOCUS \u00b7 " + f.optString("name").toUpperCase());
        if (f != null) rv.setTextColor(id(c, "s_focus"), color(f.optString("color"), MUT));
        return rv;
    }

    static RemoteViews rate(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_rate"));
        JSONObject m = nextRate(s);
        int n = count(s, "rates");
        rv.setTextViewText(id(c, "r_n"), n == 0 ? "" : rated(s) + " OF " + n);
        if (m == null) {
            rv.setTextViewText(id(c, "r_q"), n == 0 ? "Open ALIGN to load today." : "All rated today \u2713");
            for (int v = 1; v <= 5; v++) rv.setViewVisibility(id(c, "r_v" + v), View.GONE);
            PendingIntent open = open(c);
            if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        } else {
            rv.setTextViewText(id(c, "r_q"), m.optString("name") + "?");
            for (int v = 1; v <= 5; v++) rv.setViewVisibility(id(c, "r_v" + v), View.VISIBLE);
            bindRate(c, rv, "r_v", m);
        }
        return rv;
    }

    static RemoteViews stack(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_stack"));
        JSONObject st = s.optJSONObject("stack");
        JSONArray steps = st == null ? null : st.optJSONArray("steps");
        int n = steps == null ? 0 : steps.length(), done = 0;
        rv.setViewVisibility(id(c, "k_empty"), n == 0 ? View.VISIBLE : View.GONE);
        if (n == 0) {
            rv.setTextViewText(id(c, "k_empty"), s.has("day") ? "Add a stack in ALIGN." : "Open ALIGN to load today.");
            PendingIntent open = open(c);
            if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        }
        for (int i = 0; i < 6; i++) {
            JSONObject x = i < n ? steps.optJSONObject(i) : null;
            rv.setViewVisibility(id(c, "k_row" + i), x == null ? View.GONE : View.VISIBLE);
            if (x == null) continue;
            boolean on = x.optBoolean("done");
            if (on) done++;
            rv.setTextViewText(id(c, "k_box" + i), on ? "\u2713" : "");
            rv.setInt(id(c, "k_box" + i), "setBackgroundResource", res(c, "drawable", on ? "widget_box_on" : "widget_box"));
            rv.setTextViewText(id(c, "k_nm" + i), x.optString("name"));
            rv.setTextColor(id(c, "k_nm" + i), on ? DIM : INK);
            int m = x.optInt("mins");
            rv.setTextViewText(id(c, "k_mn" + i), m > 0 ? m + "M" : "");
            String xid = x.optString("id");
            rv.setOnClickPendingIntent(id(c, "k_row" + i), tap(c, code("step", xid, 1), "step", xid, st.optString("id"), 0));
        }
        rv.setTextViewText(id(c, "k_name"), st == null ? "STACK" : st.optString("name").toUpperCase());
        rv.setTextViewText(id(c, "k_n"), n == 0 ? "" : done + " OF " + n);
        for (int i = 0; i < 6; i++)
            rv.setInt(id(c, "k_s" + i), "setBackgroundColor", n > 0 && i < Math.round(6f * done / n) ? ACC : OFF);
        return rv;
    }

    static RemoteViews check(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_check"));
        JSONObject q = ask(c, s);
        rv.setViewVisibility(id(c, "c_y"), q == null ? View.GONE : View.VISIBLE);
        rv.setViewVisibility(id(c, "c_x"), q == null ? View.GONE : View.VISIBLE);
        if (q == null) {
            rv.setTextViewText(id(c, "c_w"), "ALIGN CHECK");
            rv.setTextViewText(id(c, "c_n"), count(s, "asks") == 0
                ? (s.has("day") ? "No ask-first links" : "Open ALIGN to load today.")
                : "Nothing to confirm yet");
            PendingIntent open = open(c);
            if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        } else {
            rv.setTextViewText(id(c, "c_w"), q.optString("why").toUpperCase());
            rv.setTextViewText(id(c, "c_n"), q.optString("name") + " done?");
            bindAsk(c, rv, "c_y", "c_x", q);
        }
        return rv;
    }

    static RemoteViews tenet(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_tenet"));
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        JSONObject t = s.optJSONObject("tenet");
        rv.setTextViewText(id(c, "t_label"), t == null ? "TENET" : t.optString("name").toUpperCase());
        if (t != null) rv.setTextColor(id(c, "t_label"), color(t.optString("color"), ACC));
        rv.setTextViewText(id(c, "t_text"), t == null ? "Give a tenet a line in ALIGN to see it here." : t.optString("text"));
        return rv;
    }
}
