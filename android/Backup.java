package com.elfekimuhammed.align;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// Keeps dated copies of the data in a folder the person picked, one file for
// each day the app is used, the newest KEEP of them. It only ever overwrites
// or deletes files it wrote itself since that folder was picked, so copies
// from another phone or an earlier install are left alone.
final class Backup {
    static final int KEEP = 14;
    // One at a time, and not tied to the screen: a copy started as the app is
    // put away still finishes.
    static final ExecutorService worker = Executors.newSingleThreadExecutor();

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("align.backup", Context.MODE_PRIVATE);
    }

    static Uri tree(Context c) {
        String s = prefs(c).getString("tree", "");
        return s.isEmpty() ? null : Uri.parse(s);
    }

    private static Uri folder(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    // Where a file picker should open, or null.
    static Uri start(Context c) {
        Uri tree = tree(c);
        return tree == null ? null : folder(tree);
    }

    static String state(Context c) {
        SharedPreferences p = prefs(c);
        try {
            return new JSONObject().put("folder", p.getString("name", ""))
                .put("at", p.getLong("at", 0)).put("failed", p.getBoolean("failed", false)).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    static void choose(Context c, Uri tree) {
        int access = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        c.getContentResolver().takePersistableUriPermission(tree, access);
        Uri before = tree(c);
        if (before != null && !before.equals(tree)) release(c, before);
        prefs(c).edit().clear().putString("tree", tree.toString()).putString("name", name(c, tree)).commit();
    }

    // Stops copying. The copies stay where they are.
    static void stop(Context c) {
        Uri tree = tree(c);
        prefs(c).edit().clear().commit();
        if (tree != null) release(c, tree);
    }

    private static void release(Context c, Uri tree) {
        try {
            c.getContentResolver().releasePersistableUriPermission(tree,
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException ignored) { }
    }

    private static String name(Context c, Uri tree) {
        try (Cursor q = c.getContentResolver().query(folder(tree),
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null)) {
            if (q != null && q.moveToFirst() && q.getString(0) != null && !q.getString(0).isEmpty()) return q.getString(0);
        } catch (RuntimeException ignored) { }
        return "Your folder";
    }

    // Writes the day's copy. With seal it is closed for good: the next copy,
    // even on the same day, goes into a new file.
    static void copy(Context c, String json, String day, boolean seal) {
        Uri tree = tree(c);
        if (tree == null || !day.matches("\\d{4}-\\d{2}-\\d{2}")) return;
        SharedPreferences p = prefs(c);
        boolean ok = false;
        try {
            byte[] data = json.getBytes(StandardCharsets.UTF_8);
            List<String> files = files(p);
            if (day.equals(p.getString("open", "")) && !files.isEmpty()) ok = write(c, Uri.parse(files.get(0)), data);
            if (!ok) {
                Uri made = DocumentsContract.createDocument(c.getContentResolver(), folder(tree),
                    "application/json", "align-" + day + ".json");
                if (made == null) throw new IOException();
                files.add(0, made.toString());
                p.edit().putString("files", new JSONArray(files).toString()).putString("open", day).commit();
                ok = write(c, made, data);
            }
            // Older ones go only once the new one is known to be good.
            if (ok && files.size() > KEEP) {
                for (String old : files.subList(KEEP, files.size())) remove(c, Uri.parse(old));
                p.edit().putString("files", new JSONArray(files.subList(0, KEEP)).toString()).commit();
            }
        } catch (Exception e) {
            ok = false;
        }
        SharedPreferences.Editor edit = p.edit().putBoolean("failed", !ok);
        if (ok) edit.putLong("at", System.currentTimeMillis());
        if (seal) edit.remove("open");
        edit.commit();
    }

    private static List<String> files(SharedPreferences p) {
        List<String> list = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(p.getString("files", "[]"));
            for (int i = 0; i < a.length(); i++) list.add(a.getString(i));
        } catch (JSONException ignored) { }
        return list;
    }

    // True once the file reads back as what was written.
    private static boolean write(Context c, Uri file, byte[] data) {
        try {
            try (OutputStream out = c.getContentResolver().openOutputStream(file, "wt")) {
                if (out == null) return false;
                out.write(data);
            }
            try (InputStream in = c.getContentResolver().openInputStream(file)) {
                if (in == null) return false;
                ByteArrayOutputStream back = new ByteArrayOutputStream(data.length);
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) != -1;) back.write(buf, 0, n);
                return Arrays.equals(back.toByteArray(), data);
            }
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    private static void remove(Context c, Uri file) {
        try {
            DocumentsContract.deleteDocument(c.getContentResolver(), file);
        } catch (Exception ignored) { }
    }
}
