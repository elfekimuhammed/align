package com.elfekimuhammed.align;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class BoardWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        Widgets.update(c, mgr, ids, BoardWidget.class);
    }
}
