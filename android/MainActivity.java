package com.elfekimuhammed.align;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.*;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private ValueCallback<Uri[]> picker;
    private String pendingBackup;
    private WebView web;
    // What a widget asked to open ("affirm"), until the page takes it.
    private volatile String pending;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state == null) pending = getIntent().getStringExtra("open");
        web = new WebView(this);
        web.setBackgroundColor(0xff070a10);
        // Draw edge-to-edge on every version (Android 15 forces it), then pad
        // the page by the status bar, navigation bar, cutout and keyboard so
        // nothing sits underneath them.
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xff070a10);
        root.addView(web);
        android.view.Window window = getWindow();
        window.setStatusBarColor(0xff070a10);
        window.setNavigationBarColor(0xff070a10);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout()
                    | android.view.WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return android.view.WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest request) {
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");
                Uri copies = Backup.start(MainActivity.this);
                if (copies != null) intent.putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI, copies);
                startActivityForResult(intent, 1);
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AlignNative");
        try (InputStream input = getAssets().open("index.html")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = input.read(buf)) != -1;) output.write(buf, 0, n);
            web.loadDataWithBaseURL("https://appassets.androidplatform.net/", output.toString("UTF-8"), "text/html", "UTF-8", null);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private final java.util.concurrent.ExecutorService worker = java.util.concurrent.Executors.newSingleThreadExecutor();

    private void message(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        message(results.length > 0 && results[results.length - 1] == 0
            ? "Permission granted. Tap Start again to continue."
            : "Allow precise location and notifications for ALIGN in Android settings.");
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.evaluateJavascript("window.refreshAlign?.()", null);
            web.evaluateJavascript("window.alignWidgetSync?.()", null);
        }
    }

    // Back goes through the page first (close a dialog, return to the last
    // tab); only when there is nothing left does the app close.
    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("!!(window.alignBack && window.alignBack())", handled -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    @Override protected void onDestroy() {
        worker.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    // A widget tapped while the app is open: hand the request to the page.
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String open = intent.getStringExtra("open");
        if (open != null) {
            pending = open;
            if (web != null) web.evaluateJavascript("window.alignOpen?.()", null);
        }
    }

    private void tellBackup() {
        final String state = Backup.state(this);
        runOnUiThread(() -> {
            if (!isDestroyed()) web.evaluateJavascript("window.receiveBackup?.(" + state + ")", null);
        });
    }

    public class Bridge {
        @JavascriptInterface public String backupState() {
            return Backup.state(MainActivity.this);
        }

        @JavascriptInterface public void backupFolder() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), 3);
                } catch (ActivityNotFoundException e) {
                    message("This phone has no folder picker.");
                }
            });
        }

        @JavascriptInterface public void backupStop() {
            Backup.worker.execute(() -> {
                Backup.stop(getApplicationContext());
                tellBackup();
            });
        }

        @JavascriptInterface public void backupCopy(final String json, final String day, final boolean seal) {
            Backup.worker.execute(() -> {
                Backup.copy(getApplicationContext(), json, day, seal);
                tellBackup();
            });
        }

        // The page asks once it is ready; each request is handed over once.
        @JavascriptInterface public String takeOpen() {
            String p = pending;
            pending = null;
            return p == null ? "" : p;
        }

        @JavascriptInterface public void refreshSignals(final boolean sync) {
            worker.execute(() -> {
                try {
                    final String data = Signals.snapshot(MainActivity.this, sync).toString();
                    runOnUiThread(() -> {
                        if (!isDestroyed()) web.evaluateJavascript("window.receiveSignals?.(" + data + ")", null);
                    });
                } catch (Exception ex) {
                    runOnUiThread(() -> message("Could not read signals. Check Android permissions."));
                }
            });
        }

        @JavascriptInterface public void tracking(String action, String value) {
            runOnUiThread(() -> {
                try {
                    android.content.SharedPreferences prefs = WorkMonitor.prefs(MainActivity.this);
                    switch (action) {
                        case "access":
                            startActivity(new Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS));
                            break;
                        case "screen":
                            boolean enable = "on".equals(value);
                            if (enable && !Signals.access(MainActivity.this)) { message("Allow Usage Access for ALIGN first."); break; }
                            prefs.edit().putBoolean("screen", enable).apply();
                            break;
                        case "start":
                            if (WorkMonitor.running) break;
                            if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != 0) {
                                requestPermissions(new String[]{android.Manifest.permission.ACCESS_COARSE_LOCATION,
                                    android.Manifest.permission.ACCESS_FINE_LOCATION}, 11);
                                break;
                            }
                            if (android.os.Build.VERSION.SDK_INT >= 33 &&
                                checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != 0) {
                                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 12);
                                break;
                            }
                            String name = value.isEmpty() ? WorkMonitor.ssid(MainActivity.this) : value;
                            if (name.isEmpty()) { message("Join Wi-Fi and turn on Location, or type the network name."); break; }
                            prefs.edit().putString("work", name).apply();
                            startForegroundService(new Intent(MainActivity.this, WorkMonitor.class));
                            break;
                        case "stop":
                            stopService(new Intent(MainActivity.this, WorkMonitor.class));
                            break;
                        case "forget":
                            if (!WorkMonitor.running) prefs.edit().remove("work").apply();
                            break;
                    }
                } catch (RuntimeException ex) { message("Check Location, notifications and app permissions."); }
                web.postDelayed(() -> refreshSignals(true), 450);
            });
        }


        @JavascriptInterface public void widget(String json) {
            AlignWidget.save(MainActivity.this, json);
        }

        @JavascriptInterface public String takeWidgetQueue() {
            return AlignWidget.take(MainActivity.this);
        }

        @JavascriptInterface public void backup(final String json) {
            runOnUiThread(new Runnable() {
                public void run() {
                    pendingBackup = json;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE, "align-backup.json");
                    startActivityForResult(intent, 2);
                }
            });
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == 1 && picker != null) {
            picker.onReceiveValue(uri == null ? null : new Uri[]{uri});
            picker = null;
        }
        if (code == 3 && uri != null) {
            Backup.worker.execute(() -> {
                try {
                    Backup.choose(getApplicationContext(), uri);
                } catch (RuntimeException e) {
                    runOnUiThread(() -> message("ALIGN can't save in that folder. Pick another one."));
                }
                tellBackup();
            });
        }
        if (code == 2 && uri != null) {
            try {
                if (pendingBackup == null) throw new IOException();
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
                }
                Toast.makeText(this, "Backup saved", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Backup failed. Please try again.", Toast.LENGTH_LONG).show();
            }
        }
        pendingBackup = null;
    }
}
