package com.elfekimuhammed.align;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.text.style.TypefaceSpan;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

// The home-screen widgets other than the Today list (AlignWidget): Board,
// Next up, Score, Rate, Stack, Tenet, Check and Affirmations. They all read the state the app
// writes, change it at once when tapped, and queue the tap for the app.
public class Widgets {
    static final int INK = 0xFFE9EEF7, MUT = 0xFF7D8799, DIM = 0xFF56627A, ACC = 0xFF5EF6FF,
        DARK = 0xFF05070B, GOOD = 0xFF5EF0A0, BAD = 0xFFFF7EB6;

    static final Class<?>[] KINDS = {
        BoardWidget.class, NextWidget.class, ScoreWidget.class,
        RateWidget.class, StackWidget.class, TenetWidget.class, CheckWidget.class,
        AffirmWidget.class,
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
        // Each board is laid out for its own size.
        if (kind == BoardWidget.class) {
            for (int i : ids) mgr.updateAppWidget(i, board(c, s, size(c, mgr, i)));
            return;
        }
        RemoteViews rv;
        if (kind == NextWidget.class) rv = next(c, s);
        else if (kind == ScoreWidget.class) rv = score(c, s);
        else if (kind == RateWidget.class) rv = rate(c, s);
        else if (kind == StackWidget.class) rv = stack(c, s);
        else if (kind == CheckWidget.class) rv = check(c, s);
        else if (kind == AffirmWidget.class) rv = affirm(c, s);
        else rv = tenet(c, s);
        mgr.updateAppWidget(ids, rv);
    }

    // How wide and tall a widget is right now, in dp.
    static int[] size(Context c, AppWidgetManager mgr, int id) {
        android.os.Bundle o = mgr.getAppWidgetOptions(id);
        boolean wide = c.getResources().getConfiguration().orientation
            == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int w = o == null ? 0 : o.getInt(wide ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),
            h = o == null ? 0 : o.getInt(wide ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        return new int[] {w > 0 ? w : 320, h > 0 ? h : 360};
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

    // Opens the app straight into the affirmations.
    static PendingIntent openAffirm(Context c) {
        Intent i = new Intent(c, MainActivity.class).putExtra("open", "affirm")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 901, i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static int code(String op, String a, int v) {
        return (op + ":" + a + ":" + v).hashCode() & 0x7fffffff;
    }

    static void bindItem(Context c, RemoteViews rv, String btn, JSONObject item) {
        String iid = item.optString("id");
        rv.setOnClickPendingIntent(id(c, btn), tap(c, code("item", iid, 0), "item", iid, null, 0));
    }

    static void bindRate(Context c, RemoteViews rv, String prefix, JSONObject m, JSONObject s) {
        String mid = m.optString("id");
        int picked = m.optInt("v");
        for (int v = 1; v <= 5; v++) {
            int b = id(c, prefix + v);
            rv.setOnClickPendingIntent(b, tap(c, code("rate", mid, v), "rate", mid, null, v));
            rv.setInt(b, "setBackgroundResource", v == picked ? skin(c, s, "widget_pick") : res(c, "drawable", "widget_ghost"));
            rv.setTextColor(b, v == picked ? DARK : INK);
        }
    }

    // A rating: store it, then move on to the next vital still unrated.
    static synchronized void rateTap(Context c, String mid, int v) {
        try {
            JSONObject s = fresh(c);
            JSONArray rates = s.optJSONArray("rates");
            int at = -1;
            for (int i = 0; rates != null && i < rates.length(); i++)
                if (rates.getJSONObject(i).optString("id").equals(mid)) {
                    rates.getJSONObject(i).put("v", v);
                    at = i;
                }
            queue(c, s, new JSONObject().put("k", "r").put("id", mid).put("v", v));
            int n = rates == null ? 0 : rates.length();
            for (int k = 1; at >= 0 && k < n; k++) {
                int j = (at + k) % n;
                if (rates.getJSONObject(j).optInt("v") == 0) { at = j; break; }
            }
            if (at >= 0) seek(c, at);
        } catch (Exception ignored) { }
        AlignWidget.refresh(c);
    }

    // ---------- which vital the Rate widget shows ----------

    // Kept per day: a new day starts at the first vital still unrated.
    static int cursor(Context c, JSONObject s) {
        JSONArray rates = s.optJSONArray("rates");
        int n = rates == null ? 0 : rates.length();
        if (n == 0) return -1;
        SharedPreferences p = AlignWidget.prefs(c);
        int at = p.getInt("rateAt", -1);
        if (!AlignWidget.today().equals(p.getString("rateDay", "")) || at < 0 || at >= n) {
            at = 0;
            for (int i = 0; i < n; i++) if (rates.optJSONObject(i).optInt("v") == 0) { at = i; break; }
        }
        return at;
    }

    static void seek(Context c, int at) {
        AlignWidget.prefs(c).edit().putInt("rateAt", at).putString("rateDay", AlignWidget.today()).apply();
    }

    // The arrows: step to the previous or next vital, round and round.
    static synchronized void navTap(Context c, int step) {
        JSONObject s = state(c);
        int n = count(s, "rates"), at = cursor(c, s);
        if (n > 0) seek(c, ((at + step) % n + n) % n);
        refreshAll(c);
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

    // ---------- the app's palette ----------

    // The palette's three colours, as the app last sent them.
    static int[] pal(JSONObject s) {
        int[] p = {ACC, 0xFFA78BFF, 0xFFFF8AD8};
        JSONArray a = s.optJSONArray("colors");
        for (int i = 0; a != null && i < 3 && i < a.length(); i++) p[i] = color(a.optString(i), p[i]);
        return p;
    }

    // A drawable in the palette's colours (widget_btn_p3 …), else the default.
    static int skin(Context c, JSONObject s, String base) {
        int r = res(c, "drawable", base + "_p" + s.optInt("palette", 0));
        return r != 0 ? r : res(c, "drawable", base);
    }

    static void card(Context c, RemoteViews rv, JSONObject s) {
        rv.setInt(id(c, "root"), "setBackgroundResource", skin(c, s, "widget_bg"));
        // Every widget but the two with a poster gets a dim light of its own behind it.
        int layout = rv.getLayoutId();
        if (layout != res(c, "layout", "align_affirm") && layout != res(c, "layout", "align_board"))
            rv.setImageViewBitmap(id(c, "glow"),
                light(colours(s), s.optString("day").hashCode() * 131L + layout, 480, 360, false));
    }

    static void bg(Context c, RemoteViews rv, String view, JSONObject s, String base) {
        rv.setInt(id(c, view), "setBackgroundResource", skin(c, s, base));
    }

    // One ring per tenet, outside in, swept to the week's mean out of 5.
    static Bitmap rings(Context c, JSONObject s, int dp, float stroke, float gap) {
        int px = Math.min(720, Math.round(dp * c.getResources().getDisplayMetrics().density));
        Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        JSONObject sc = s.optJSONObject("score");
        JSONArray ts = sc == null ? null : sc.optJSONArray("tenets");
        int n = ts == null ? 0 : Math.min(ts.length(), 5);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        float w = px * stroke, g = px * gap, glow = w * 0.9f, r = px / 2f - w / 2f - glow, mid = px / 2f;
        p.setStrokeWidth(w);
        for (int i = 0; i < Math.max(n, 1) && r > w; i++, r -= w + g) {
            RectF o = new RectF(mid - r, mid - r, mid + r, mid + r);
            p.clearShadowLayer();
            p.setColor(0x17FFFFFF);
            cv.drawOval(o, p);
            JSONObject t = i < n ? ts.optJSONObject(i) : null;
            double m = t == null ? Double.NaN : t.optDouble("mean", Double.NaN);
            if (Double.isNaN(m) || m <= 0) continue;
            int col = color(t.optString("color"), ACC);
            p.setColor(col);
            p.setShadowLayer(glow, 0, 0, (col & 0x00FFFFFF) | 0x99000000);
            cv.drawArc(o, -90, (float) (360 * Math.min(5, m) / 5), false, p);
        }
        return b;
    }

    static void span(SpannableStringBuilder b, String text, Object... spans) {
        int at = b.length();
        b.append(text);
        for (Object o : spans) b.setSpan(o, at, b.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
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

    // ---------- widgets ----------

    // One widget for everything. From the top: the poster, which opens the
    // affirmations, with the week inside its rings; then a vital to rate, a
    // link's question, what is next, the stack in progress, the tenets' weeks
    // and more open items, as many as the height has room for. The poster
    // takes what is left, so there is never an empty foot.
    static RemoteViews board(Context c, JSONObject s, int[] size) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_board"));
        int[] p = pal(s);
        card(c, rv, s);
        boolean empty = !s.has("day");
        JSONArray rates = s.optJSONArray("rates");
        int vitals = count(s, "rates"), done = rated(s), at = cursor(c, s);
        JSONObject vital = at < 0 ? null : rates.optJSONObject(at), q = ask(c, s), nx = firstOpen(s, 0),
            st = s.optJSONObject("stack"), sc = s.optJSONObject("score"), t = s.optJSONObject("tenet");
        JSONArray steps = st == null ? null : st.optJSONArray("steps"),
            ts = sc == null ? null : sc.optJSONArray("tenets");
        boolean anyTenet = ts != null && ts.length() > 0;

        // What fits. Lines of text grow with the phone's text size.
        float k = c.getResources().getConfiguration().fontScale;
        int hour = java.time.LocalTime.now().getHour(), beam = size[0] - 38 - (anyTenet ? 124 : 0);
        String name = s.optString("name"), hello = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
        int beside = hello.length() + name.length() + (name.isEmpty() ? 1 : 3);
        boolean own = !name.isEmpty() && beside * 0.56f * k * 19 > beam;
        int h = size[1], line = Math.round(14 * k), head = Math.round((h < 400 ? 80 : 108) + (own ? 62 : 36) * k), room = h - 16 - head;
        boolean all = vitals > 0 && done == vitals;
        int need = all ? 14 + line : 104 + line;
        boolean rate = !empty && vitals > 0 && room >= need;
        if (rate) room -= need;
        need = Math.round(32 + 32 * k);
        boolean asks = !empty && q != null && room >= need;
        if (asks) room -= need;
        need = 18 + line + Math.max(44, Math.round(39 * k));
        boolean next = !empty && room >= need;
        if (next) room -= need;
        need = 57 + line;
        boolean stack = !empty && steps != null && steps.length() > 0 && room >= need;
        if (stack) room -= need;
        need = Math.round(8 + 31 * k);
        boolean weeks = !empty && anyTenet && h >= 430 && room >= need;
        if (weeks) room -= need;
        int more = 0;
        while (next && more < 4 && room >= 43 && firstOpen(s, more + 1) != null) { more++; room -= 43; }

        // ---- the poster
        int tall = head + Math.max(0, room);
        rv.setImageViewBitmap(id(c, "b_art"), heroArt(colours(s), p, s.optString("day").hashCode() * 31L + p[0], size[0], tall));
        rv.setOnClickPendingIntent(id(c, "b_head"), openAffirm(c));
        java.time.LocalDate d = java.time.LocalDate.parse(AlignWidget.today());
        String date = (size[0] < 320 ? "" : d.getDayOfWeek().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.getDefault()) + " ")
            + d.getDayOfMonth() + " " + d.getMonth().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.getDefault());
        rv.setTextViewText(id(c, "b_date"), ("ALIGN // " + date).toUpperCase());
        fit(rv, id(c, "b_date"), 9 + date.length(), beam, 0.72f * k, 10, 7);
        fit(rv, id(c, "b_read"), 13, beam, 0.76f * k, 11, 8);
        // "Evening, V." with the name in the palette's first colour, set in
        // italic serif; under the greeting when they don't fit side by side.
        SpannableStringBuilder greet = new SpannableStringBuilder(hello);
        if (name.isEmpty()) greet.append(".");
        else {
            greet.append(own ? ",\n" : ", ");
            span(greet, name + ".", new ForegroundColorSpan(p[0]), new StyleSpan(Typeface.ITALIC), new TypefaceSpan("serif"));
        }
        rv.setInt(id(c, "b_greet"), "setMaxLines", own ? 2 : 1);
        fit(rv, id(c, "b_greet"), own ? Math.max(hello.length() + 1, name.length() + 1) : beside, beam, 0.56f * k, 25, 14);
        rv.setTextViewText(id(c, "b_greet"), greet);
        rv.setTextViewText(id(c, "b_tenet"), t == null ? "" : t.optString("text"));
        // A long line gets the room of the one under it on a short poster.
        boolean longer = t != null && t.optString("text").length() * k > (size[0] - 158) / 6.4f;
        rv.setInt(id(c, "b_tenet"), "setMaxLines", longer ? 2 : 1);
        rv.setViewVisibility(id(c, "b_tenet"), t == null || tall < (own ? 134 : 90) * k ? View.GONE : View.VISIBLE);
        rv.setViewVisibility(id(c, "b_read"), tall >= ((longer ? 175 : 125) + (own ? 26 : 0)) * (0.5f + k / 2) ? View.VISIBLE : View.GONE);
        rv.setTextColor(id(c, "b_read"), p[0]);
        rv.setViewVisibility(id(c, "b_score"), anyTenet ? View.VISIBLE : View.GONE);
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "b_score"), open);
        if (anyTenet) {
            rv.setImageViewBitmap(id(c, "b_ring"), rings(c, s, 112, 0.045f, 0.022f));
            double week = sc.optDouble("week", Double.NaN), delta = sc.optDouble("delta", Double.NaN);
            // Sized to the ring, whatever the phone's text size.
            rv.setTextViewTextSize(id(c, "b_week"), android.util.TypedValue.COMPLEX_UNIT_DIP, 17);
            rv.setTextViewTextSize(id(c, "b_delta"), android.util.TypedValue.COMPLEX_UNIT_DIP, 10);
            rv.setTextViewText(id(c, "b_week"), Double.isNaN(week) ? "\u2014" : num(week));
            rv.setTextViewText(id(c, "b_delta"), Double.isNaN(delta) ? "" : (delta >= 0 ? "\u25b2" : "\u25bc") + num(Math.abs(delta)));
            rv.setTextColor(id(c, "b_delta"), !Double.isNaN(delta) && delta < 0 ? BAD : GOOD);
        }

        rv.setViewVisibility(id(c, "b_empty"), empty ? View.VISIBLE : View.GONE);
        Bitmap slashes = slashes(c, p[0]);
        for (int i = 0; i < 4; i++) rv.setImageViewBitmap(id(c, "b_hz" + i), slashes);

        // ---- each tenet's week
        rv.setViewVisibility(id(c, "b_tenets"), weeks ? View.VISIBLE : View.GONE);
        for (int i = 0; weeks && i < 4; i++) {
            JSONObject x = i < ts.length() ? ts.optJSONObject(i) : null;
            rv.setViewVisibility(id(c, "b_t" + i), x == null ? View.GONE : View.VISIBLE);
            if (x == null) continue;
            double m = x.optDouble("mean", Double.NaN);
            rv.setTextColor(id(c, "b_tv" + i), color(x.optString("color"), p[0]));
            rv.setTextViewText(id(c, "b_tv" + i), Double.isNaN(m) ? "\u2014" : String.format(java.util.Locale.US, "%.1f", m));
            rv.setTextViewText(id(c, "b_tn" + i), x.optString("name").toUpperCase());
            fit(rv, id(c, "b_tn" + i), x.optString("name").length(), (size[0] - 36) / Math.min(4, ts.length()) - 5, 0.63f * k, 9, 6.5f);
        }

        // ---- a vital to rate, with arrows to the others
        rv.setViewVisibility(id(c, "b_rate"), rate && !all ? View.VISIBLE : View.GONE);
        rv.setViewVisibility(id(c, "b_rated"), rate && all ? View.VISIBLE : View.GONE);
        if (rate && all) {
            double sum = 0;
            for (int i = 0; i < vitals; i++) sum += rates.optJSONObject(i).optInt("v");
            rv.setTextViewText(id(c, "b_ra"), "ALL " + vitals + " RATED \u2713");
            rv.setTextViewText(id(c, "b_rb"), "TODAY " + String.format(java.util.Locale.US, "%.1f", sum / vitals));
        } else if (rate) {
            rv.setTextViewText(id(c, "b_qn"), done + " OF " + vitals + " RATED");
            rv.setImageViewBitmap(id(c, "b_dots"), dots(c, rates, at, p[0]));
            rv.setTextViewText(id(c, "b_q"), vital.optString("name"));
            rv.setOnClickPendingIntent(id(c, "b_prev"), tap(c, code("nav", "", -1), "nav", "", null, -1));
            rv.setOnClickPendingIntent(id(c, "b_fwd"), tap(c, code("nav", "", 1), "nav", "", null, 1));
            bindRate(c, rv, "b_v", vital, s);
        }

        // ---- a question from an ask-first link
        rv.setViewVisibility(id(c, "b_ask"), asks ? View.VISIBLE : View.GONE);
        if (asks) {
            bg(c, rv, "b_ask", s, "widget_ask");
            bg(c, rv, "b_ay", s, "widget_btn");
            rv.setTextColor(id(c, "b_aw"), p[1]);
            rv.setTextViewText(id(c, "b_aw"), q.optString("why").toUpperCase());
            rv.setTextViewText(id(c, "b_an"), q.optString("name") + " \u2014 done?");
            bindAsk(c, rv, "b_ay", "b_ax", q);
        }

        // ---- next up, and more open items
        rv.setViewVisibility(id(c, "b_next"), next ? View.VISIBLE : View.GONE);
        if (next) {
            JSONObject plan = s.optJSONObject("plan");
            int left = plan == null ? 0 : plan.optInt("left");
            String start = plan == null || s.has("stale") ? "" : plan.optString("startBy");
            String plans = left == 0 ? "" : (AlignWidget.duration(left).replace(" min", "m").replace(" h", "h")
                + (start.isEmpty() ? " left" : " \u00b7 by " + start)).toUpperCase();
            rv.setTextViewText(id(c, "b_plan"), plans);
            fit(rv, id(c, "b_plan"), plans.length(), size[0] - 84 - 52 * k, 0.72f * k, 10, 7);
            rv.setViewVisibility(id(c, "b_nd"), nx == null ? View.GONE : View.VISIBLE);
            rv.setViewVisibility(id(c, "b_ns"), nx == null ? View.GONE : View.VISIBLE);
            if (nx == null)
                rv.setTextViewText(id(c, "b_nn"), count(s, "items") == 0 ? "Nothing due" : "All done \u2713");
            else {
                rv.setTextViewText(id(c, "b_nn"), nx.optString("name"));
                SpannableStringBuilder what = new SpannableStringBuilder(sub(nx).toUpperCase());
                // A weekly quota as a row of dots too, lit for the times done.
                int per = nx.optInt("per");
                if (per > 0 && per <= 7) {
                    what.append("  ");
                    for (int i = 0; i < per; i++)
                        span(what, "\u25cf", new ForegroundColorSpan(i < nx.optInt("count") ? p[0] : 0x33FFFFFF));
                }
                rv.setTextViewText(id(c, "b_ns"), what);
                bg(c, rv, "b_nd", s, "widget_btn");
                bindItem(c, rv, "b_nd", nx);
            }
        }
        for (int i = 0; i < 4; i++) {
            JSONObject o = i < more ? firstOpen(s, i + 1) : null;
            rv.setViewVisibility(id(c, "b_o" + i), o == null ? View.GONE : View.VISIBLE);
            if (o == null) continue;
            rv.setTextViewText(id(c, "b_on" + i), o.optString("name"));
            int m = o.optInt("mins");
            rv.setTextViewText(id(c, "b_os" + i), o.has("per") ? o.optInt("count") + "/" + o.optInt("per")
                : m > 0 ? m + "M" : "");
            bindItem(c, rv, "b_ob" + i, o);
        }

        // ---- the stack in progress: a chip per habit, tap to tick. Of a long
        // one, the four around the habit you are at.
        rv.setViewVisibility(id(c, "b_stack"), stack ? View.VISIBLE : View.GONE);
        if (stack) {
            int n = steps.length(), ticked = 0, mins = 0, now = -1;
            for (int i = 0; i < n; i++) {
                JSONObject x = steps.optJSONObject(i);
                if (x.optBoolean("done")) ticked++;
                else if (now < 0) now = i;
                mins += x.optInt("mins");
            }
            int from = Math.max(0, Math.min(now < 0 ? 0 : now - 1, n - 4));
            rv.setTextViewText(id(c, "b_sn"), st.optString("name").toUpperCase());
            rv.setTextViewText(id(c, "b_sm"), ticked + " OF " + n + (mins > 0 ? " \u00b7 " + mins + "M" : ""));
            for (int i = 0; i < 4; i++) {
                int cid = id(c, "b_c" + i);
                JSONObject x = from + i < n ? steps.optJSONObject(from + i) : null;
                rv.setViewVisibility(cid, x == null ? View.GONE : View.VISIBLE);
                if (x == null) continue;
                boolean on = x.optBoolean("done");
                String says = (on ? "\u2713" : "") + x.optString("name");
                rv.setTextViewText(cid, says);
                fit(rv, cid, says.length() + (on ? 0.6f : 0), (size[0] - 54) / Math.min(4, n) - 9, 0.65f * k, 12, 7);
                rv.setTextColor(cid, INK);
                if (on) bg(c, rv, "b_c" + i, s, "widget_chip_on");
                else if (from + i == now) bg(c, rv, "b_c" + i, s, "widget_chip_now");
                else rv.setInt(cid, "setBackgroundResource", res(c, "drawable", "widget_chip"));
                String xid = x.optString("id"), sid = st.optString("id");
                rv.setOnClickPendingIntent(cid, tap(c, code("step", xid, 0), "step", xid, sid, 0));
            }
        }
        return rv;
    }

    // The largest text size, up to a limit, at which so many letters fit.
    static void fit(RemoteViews rv, int view, float letters, float dp, float each, float max, float min) {
        rv.setTextViewTextSize(view, android.util.TypedValue.COMPLEX_UNIT_SP,
            Math.max(min, Math.min(max, dp / (each * Math.max(1, letters)))));
    }

    // Hazard slashes before a section's name, as between the app's cards.
    static Bitmap slashes(Context c, int col) {
        float d = c.getResources().getDisplayMetrics().density;
        int w = Math.round(30 * d), h = Math.round(9 * d);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < 4; i++) {
            float x = i * 7 * d;
            Path a = new Path();
            a.moveTo(x + 4.5f * d, 0);
            a.lineTo(x + 8 * d, 0);
            a.lineTo(x + 3.5f * d, h);
            a.lineTo(x, h);
            a.close();
            p.setColor(withAlpha(col, 255 - i * 55));
            cv.drawPath(a, p);
        }
        return b;
    }

    // The board's poster: the day's light, cut off below along a neon line
    // that steps up at a slant, like the cards in the app.
    static Bitmap heroArt(int[] cols, int[] pal, long seed, int wdp, int hdp) {
        int w = 640, h = Math.max(160, Math.min(900, Math.round(640f * hdp / Math.max(1, wdp))));
        Bitmap b = light(cols, seed, w, h, true);
        Canvas cv = new Canvas(b);
        float step = 26, x0 = w * 0.56f, low = h - 3, high = low - step;
        Path under = new Path();
        under.moveTo(0, low);
        under.lineTo(x0, low);
        under.lineTo(x0 + step, high);
        under.lineTo(w, high);
        under.lineTo(w, h);
        under.lineTo(0, h);
        under.close();
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
        cv.drawPath(under, p);
        Path edge = new Path();
        edge.moveTo(0, low);
        edge.lineTo(x0, low);
        edge.lineTo(x0 + step, high);
        edge.lineTo(w, high);
        p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setShader(new LinearGradient(0, 0, w, 0, new int[] {pal[0], pal[1], withAlpha(pal[2], 0x66)}, null, Shader.TileMode.CLAMP));
        p.setStrokeWidth(7);
        p.setMaskFilter(new BlurMaskFilter(7, BlurMaskFilter.Blur.NORMAL));
        cv.drawPath(edge, p);
        p.setMaskFilter(null);
        p.setStrokeWidth(2.4f);
        cv.drawPath(edge, p);
        // Slashes hang in the step.
        p.setStyle(Paint.Style.FILL);
        for (int i = 0; i < 9; i++) {
            float x = x0 + step + 14 + i * 14;
            Path a = new Path();
            a.moveTo(x + 12, high + 9);
            a.lineTo(x + 18, high + 9);
            a.lineTo(x + 6, low);
            a.lineTo(x, low);
            a.close();
            p.setAlpha(230 - i * 24);
            cv.drawPath(a, p);
        }
        return b;
    }

    static RemoteViews next(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_next"));
        card(c, rv, s);
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        JSONObject nx = firstOpen(s, 0);
        if (nx == null) {
            rv.setTextViewText(id(c, "n_name"), !s.has("day") ? "Open ALIGN" : count(s, "items") == 0 ? "Nothing due" : "All done \u2713");
            rv.setViewVisibility(id(c, "n_done"), View.GONE);
        } else {
            rv.setTextViewText(id(c, "n_name"), nx.optString("name"));
            rv.setViewVisibility(id(c, "n_done"), View.VISIBLE);
            bg(c, rv, "n_done", s, "widget_btn");
            bindItem(c, rv, "n_done", nx);
        }
        return rv;
    }

    static RemoteViews score(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_score"));
        card(c, rv, s);
        PendingIntent open = open(c);
        if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
        JSONObject sc = s.optJSONObject("score");
        double week = sc == null ? Double.NaN : sc.optDouble("week", Double.NaN),
            delta = sc == null ? Double.NaN : sc.optDouble("delta", Double.NaN);
        rv.setTextViewText(id(c, "s_num"), Double.isNaN(week) ? "\u2014" : num(week));
        rv.setTextViewText(id(c, "s_delta"), Double.isNaN(delta) ? "" : (delta >= 0 ? "\u25b2 " : "\u25bc ") + num(Math.abs(delta)));
        rv.setTextColor(id(c, "s_delta"), !Double.isNaN(delta) && delta < 0 ? BAD : GOOD);
        rv.setImageViewBitmap(id(c, "s_ring"), rings(c, s, 200, 0.04f, 0.018f));
        return rv;
    }

    static RemoteViews rate(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_rate"));
        int[] p = pal(s);
        card(c, rv, s);
        JSONArray rates = s.optJSONArray("rates");
        int n = count(s, "rates"), done = rated(s), at = cursor(c, s);
        JSONObject m = at < 0 ? null : rates.optJSONObject(at);
        String[] row = {"r_prev", "r_next", "r_d", "r_dots", "r_v1", "r_v2", "r_v3", "r_v4", "r_v5"};
        for (String v : row) rv.setViewVisibility(id(c, v), m == null ? View.GONE : View.VISIBLE);
        rv.setTextColor(id(c, "r_n"), p[0]);
        if (m == null) {
            rv.setTextViewText(id(c, "r_n"), "VITALS");
            rv.setTextViewText(id(c, "r_q"), "Open ALIGN to load today.");
            PendingIntent open = open(c);
            if (open != null) rv.setOnClickPendingIntent(id(c, "root"), open);
            return rv;
        }
        rv.setTextViewText(id(c, "r_n"), done == n ? "ALL RATED \u2713" : done + " OF " + n);
        rv.setTextViewText(id(c, "r_q"), m.optString("name"));
        String q = m.optString("q");
        rv.setTextViewText(id(c, "r_d"), q);
        rv.setViewVisibility(id(c, "r_d"), q.isEmpty() ? View.GONE : View.VISIBLE);
        rv.setImageViewBitmap(id(c, "r_dots"), dots(c, rates, at, p[0]));
        rv.setOnClickPendingIntent(id(c, "r_prev"), tap(c, code("nav", "", -1), "nav", "", null, -1));
        rv.setOnClickPendingIntent(id(c, "r_next"), tap(c, code("nav", "", 1), "nav", "", null, 1));
        bindRate(c, rv, "r_v", m, s);
        return rv;
    }

    // A dot per vital: lit once rated, ringed for the one shown.
    static Bitmap dots(Context c, JSONArray rates, int at, int lit) {
        float d = c.getResources().getDisplayMetrics().density;
        int n = Math.min(rates.length(), 12);
        float r = 2.6f * d, gap = 4.4f * d, pad = 2f * d;
        int w = Math.max(1, Math.round(n * (2 * r) + (n - 1) * gap + 2 * pad)), h = Math.round(2 * r + 2 * pad);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < n; i++) {
            float x = pad + r + i * (2 * r + gap), y = h / 2f;
            boolean on = rates.optJSONObject(i).optInt("v") > 0;
            pt.setStyle(Paint.Style.FILL);
            pt.setColor(on ? lit : 0x33FFFFFF);
            cv.drawCircle(x, y, i == at ? r * 0.62f : r, pt);
            if (i == at) {
                pt.setStyle(Paint.Style.STROKE);
                pt.setStrokeWidth(1.2f * d);
                pt.setColor(INK);
                cv.drawCircle(x, y, r + 0.4f * d, pt);
            }
        }
        return b;
    }

    static RemoteViews stack(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_stack"));
        int[] p = pal(s);
        card(c, rv, s);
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
            if (on) bg(c, rv, "k_box" + i, s, "widget_box_on");
            else rv.setInt(id(c, "k_box" + i), "setBackgroundResource", res(c, "drawable", "widget_box"));
            rv.setTextViewText(id(c, "k_nm" + i), x.optString("name"));
            rv.setTextColor(id(c, "k_nm" + i), on ? DIM : INK);
            int m = x.optInt("mins");
            rv.setTextViewText(id(c, "k_mn" + i), m > 0 ? m + "M" : "");
            String xid = x.optString("id");
            rv.setOnClickPendingIntent(id(c, "k_row" + i), tap(c, code("step", xid, 1), "step", xid, st.optString("id"), 0));
        }
        rv.setTextViewText(id(c, "k_name"), st == null ? "STACK" : (st.optString("name") + " stack").toUpperCase());
        rv.setTextViewText(id(c, "k_n"), n == 0 ? "" : done + " OF " + n);
        rv.setTextColor(id(c, "k_n"), p[0]);
        for (int i = 0; i < 6; i++)
            rv.setInt(id(c, "k_s" + i), "setBackgroundColor", n > 0 && i < Math.round(6f * done / n) ? p[0] : 0x1AFFFFFF);
        return rv;
    }

    static RemoteViews check(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_check"));
        card(c, rv, s);
        rv.setTextColor(id(c, "c_w"), pal(s)[1]);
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
            rv.setTextViewText(id(c, "c_n"), q.optString("name") + " \u2014 done?");
            bg(c, rv, "c_y", s, "widget_btn");
            bindAsk(c, rv, "c_y", "c_x", q);
        }
        return rv;
    }

    static RemoteViews tenet(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_tenet"));
        card(c, rv, s);
        rv.setOnClickPendingIntent(id(c, "root"), openAffirm(c));
        JSONObject t = s.optJSONObject("tenet");
        rv.setTextViewText(id(c, "t_label"), t == null ? "TENET" : t.optString("name").toUpperCase());
        rv.setTextColor(id(c, "t_label"), t == null ? pal(s)[0] : color(t.optString("color"), pal(s)[0]));
        rv.setTextViewText(id(c, "t_text"), t == null ? "Give a tenet a line in ALIGN to see it here." : t.optString("text"));
        return rv;
    }

    // ---------- affirmations ----------

    static RemoteViews affirm(Context c, JSONObject s) {
        RemoteViews rv = new RemoteViews(c.getPackageName(), res(c, "layout", "align_affirm"));
        card(c, rv, s);
        rv.setOnClickPendingIntent(id(c, "root"), openAffirm(c));
        JSONObject a = s.optJSONObject("affirm"), t = s.optJSONObject("tenet");
        int n = a == null ? 0 : a.optInt("n");
        int[] cols = colours(s);
        rv.setImageViewBitmap(id(c, "a_art"), poster(c, cols, s.optString("day")));
        rv.setTextColor(id(c, "a_kick"), mixWhite(cols[1], 0.35f));
        rv.setTextViewText(id(c, "a_kick"), "AFFIRMATIONS");
        rv.setTextViewText(id(c, "a_title"), n == 0 ? "Write a tenet" : "Read your tenets");
        rv.setTextViewText(id(c, "a_line"), t == null ? "One at a time, to start the day in the right mood." : t.optString("text"));
        return rv;
    }

    // Up to three colours for the light: the tenets' own, else the palette's.
    static int[] colours(JSONObject s) {
        int[] p = pal(s), out = {p[0], p[1], p[2]};
        JSONObject a = s.optJSONObject("affirm");
        JSONArray cs = a == null ? null : a.optJSONArray("colors");
        int n = cs == null ? 0 : cs.length();
        for (int i = 0; i < 3 && n > 0; i++) out[i] = color(cs.optString(i % n), out[i]);
        return out;
    }

    static int mixWhite(int col, float t) {
        int r = (col >> 16) & 255, g = (col >> 8) & 255, b = col & 255;
        r += Math.round((255 - r) * t);
        g += Math.round((255 - g) * t);
        b += Math.round((255 - b) * t);
        return 0xFF000000 | (r << 16) | (g << 8) | b;
    }

    static int withAlpha(int col, int a) {
        return (col & 0x00FFFFFF) | (a << 24);
    }

    // A small light poster like the app's: a deep ground and a soft ribbon of
    // light in the tenets' colours, a haze, a body and a bright core, shaped
    // afresh each day.
    static Bitmap poster(Context c, int[] cols, String day) {
        return light(cols, day.hashCode() * 31L + cols[0], 640, 480, true);
    }

    // The light itself. Full strength for the poster; behind the other
    // widgets it is quieter, set to one side and veiled, so their words and
    // buttons stay the brightest things on them.
    static Bitmap light(int[] cols, long seed, int w, int h, boolean full) {
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        java.util.Random r = new java.util.Random(seed);
        Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
        g.setShader(new LinearGradient(0, 0, w * 0.4f, h, 0xFF050816, 0xFF0B1230, Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, g);
        float gx = r.nextBoolean() ? 0.85f : 0.15f;
        g.setShader(new RadialGradient(w * gx, h * 0.15f, w * 0.7f,
            withAlpha(cols[1], full ? 0x40 : 0x30), 0x00000000, Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, g);
        // The ribbon: a slow S across, ends fading out. Behind a widget it
        // keeps to the top or the foot, where there is least to read.
        Path path = new Path();
        float y0, y3, c1, c2;
        if (full) {
            y0 = h * (0.25f + r.nextFloat() * 0.2f);
            y3 = h * (0.55f + r.nextFloat() * 0.25f);
            c1 = h * (0.95f + r.nextFloat() * 0.1f);
            c2 = -h * (0.05f + r.nextFloat() * 0.15f);
        } else if (r.nextBoolean()) {
            y0 = h * (0.05f + r.nextFloat() * 0.15f);
            y3 = h * (0.2f + r.nextFloat() * 0.2f);
            c1 = h * (0.45f + r.nextFloat() * 0.15f);
            c2 = -h * (0.15f + r.nextFloat() * 0.1f);
        } else {
            y0 = h * (0.75f + r.nextFloat() * 0.2f);
            y3 = h * (0.6f + r.nextFloat() * 0.2f);
            c1 = h * (1.15f + r.nextFloat() * 0.1f);
            c2 = h * (0.45f + r.nextFloat() * 0.1f);
        }
        boolean flip = r.nextBoolean();
        float xa = flip ? w * 1.1f : -w * 0.1f, xb = flip ? -w * 0.1f : w * 1.1f;
        path.moveTo(xa, y0);
        path.cubicTo(w * (flip ? 0.65f : 0.35f) + (r.nextFloat() - 0.5f) * w * 0.15f, c1,
            w * (flip ? 0.3f : 0.7f) + (r.nextFloat() - 0.5f) * w * 0.1f, c2, xb, y3);
        Shader along = new LinearGradient(0, 0, w, 0,
            new int[] {withAlpha(cols[0], 0), cols[0], cols[1], cols[2], withAlpha(cols[2], 0)},
            new float[] {0f, 0.2f, 0.5f, 0.8f, 1f}, Shader.TileMode.CLAMP);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setShader(along);
        float k = w / 640f, dim = full ? 1f : 0.62f;
        float[][] layers = {{90, 60, 0.35f}, {34, 18, 0.85f}, {12, 6, 1f}};
        for (float[] l : layers) {
            p.setStrokeWidth(l[0] * k);
            p.setMaskFilter(new BlurMaskFilter(l[1] * k, BlurMaskFilter.Blur.NORMAL));
            p.setAlpha(Math.round(255 * l[2] * dim));
            cv.drawPath(path, p);
        }
        // The core runs to white, as bright light does.
        p.setShader(null);
        p.setColor(full ? 0xCCFFFFFF : 0x80FFFFFF);
        p.setStrokeWidth(3 * k);
        p.setMaskFilter(new BlurMaskFilter(3 * k, BlurMaskFilter.Blur.NORMAL));
        cv.drawPath(path, p);
        // Fine grain, so it reads as light rather than a flat drawing.
        Paint grain = new Paint();
        for (int i = 0; i < 2600 * w / 640; i++) {
            grain.setColor(r.nextBoolean() ? 0x0FFFFFFF : 0x14000000);
            cv.drawPoint(r.nextFloat() * w, r.nextFloat() * h, grain);
        }
        if (full) {
            // A shade at the foot keeps the words legible.
            g.setShader(new LinearGradient(0, h * 0.45f, 0, h, 0x00000000, 0xB0050810, Shader.TileMode.CLAMP));
        } else {
            // An even veil, so the light glows through rather than competes.
            g.setShader(null);
            g.setColor(0x52050816);
        }
        cv.drawRect(0, 0, w, h, g);
        return b;
    }
}
