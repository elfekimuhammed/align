package com.elfekimuhammed.align;

import android.app.*;
import android.content.*;
import android.net.*;
import android.net.wifi.*;
import android.os.*;
import java.time.*;

// Work Wi-Fi time. Android tells the service the moment Wi-Fi connects or
// drops, so it only needs a slow check (every 15 minutes) as a backstop,
// not a wake-up every minute.
public final class WorkMonitor extends Service {
    static final long POLL = 15 * 60000, GAP = 16 * 60000;
    static volatile boolean running;
    static volatile String status = "Stopped";
    private final Handler timer = new Handler(Looper.getMainLooper());
    private long last;
    private boolean matched;
    private String network;
    private ConnectivityManager.NetworkCallback callback;
    private final Runnable poll = new Runnable() {
        public void run() {
            if (!running) return;
            sample();
            timer.postDelayed(this, POLL);
        }
    };

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("signals", MODE_PRIVATE);
    }

    @SuppressWarnings("deprecation")
    static String ssid(Context context) {
        try {
            WifiManager wifi = context.getApplicationContext().getSystemService(WifiManager.class);
            WifiInfo info = wifi.getConnectionInfo();
            String name = info == null ? null : info.getSSID();
            if (name == null || WifiManager.UNKNOWN_SSID.equals(name)) return "";
            if (name.length() >= 2 && name.startsWith("\"") && name.endsWith("\""))
                return name.substring(1, name.length() - 1);
            return name;
        } catch (RuntimeException e) { return ""; }
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || "stop".equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        network = prefs(this).getString("work", "");
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("work", "Work Wi-Fi", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 1,
            new Intent(this, WorkMonitor.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
        Notification note = new Notification.Builder(this, "work")
            .setSmallIcon(android.R.drawable.ic_menu_recent_history)
            .setContentTitle("ALIGN · Work Wi-Fi")
            .setContentText("Checking for your work network")
            .setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_IMMUTABLE))
            .addAction(new Notification.Action.Builder(null, "Stop", stop).build()).build();
        try {
            startForeground(41, note);
        } catch (RuntimeException ex) {
            status = "Check precise location and turn on Location, then try again.";
            stopSelf();
            return START_NOT_STICKY;
        }
        if (running) return START_NOT_STICKY;
        running = true;
        poll.run();
        callback = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { sample(); }
            @Override public void onLost(Network n) { sample(); }
        };
        try {
            getSystemService(ConnectivityManager.class).registerNetworkCallback(
                new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(),
                callback, timer);
        } catch (RuntimeException ex) { callback = null; }
        return START_NOT_STICKY;
    }

    private void sample() {
        if (!running) return;
        long now = System.currentTimeMillis();
        String current = ssid(this);
        boolean here = !network.isEmpty() && network.equals(current);
        status = current.isEmpty() ? "No readable Wi-Fi" : here ? "Work network detected" : "Away from work network";
        SharedPreferences data = prefs(this);
        SharedPreferences.Editor editor = data.edit();
        ZoneId zone = ZoneId.systemDefault();
        LocalDate day = Instant.ofEpochMilli(now).atZone(zone).toLocalDate();
        if (here) {
            String first = "first:" + day;
            if (!data.contains(first)) editor.putLong(first, now);
            editor.putLong("last:" + day, now);
        }
        // Credit the time since the last check when the last check was at work:
        // still there, or just left (a drop is reported the moment it happens).
        // Gaps longer than two checks (phone asleep, service stopped) are not
        // filled in.
        if (matched || here) {
            if (matched && now > last && now - last <= GAP) {
                long midnight = day.atStartOfDay(zone).toInstant().toEpochMilli();
                long start = Math.max(last, midnight);
                String key = "work:" + day;
                editor.putLong(key, data.getLong(key, 0) + now - start);
                if (start > last) {
                    String prior = "work:" + day.minusDays(1);
                    editor.putLong(prior, data.getLong(prior, 0) + start - last);
                }
            }
            editor.apply();
        }
        matched = here;
        last = now;
    }

    @Override public void onDestroy() {
        if (running) {
            sample();
            running = false;
            status = "Stopped";
        }
        timer.removeCallbacksAndMessages(null);
        if (callback != null) getSystemService(ConnectivityManager.class).unregisterNetworkCallback(callback);
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
