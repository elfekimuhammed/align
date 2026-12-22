package com.elfekimuhammed.align;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

public class BoardWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        Widgets.update(c, mgr, ids, BoardWidget.class);
    }

    // Resized: other sections fit now.
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager mgr, int id, Bundle o) {
        Widgets.update(c, mgr, new int[] {id}, BoardWidget.class);
    }
}
