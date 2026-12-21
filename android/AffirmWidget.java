package com.elfekimuhammed.align;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

// A small light poster; tapping it opens the affirmations.
public class AffirmWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        Widgets.update(c, mgr, ids, AffirmWidget.class);
    }
}
