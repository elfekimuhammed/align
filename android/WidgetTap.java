package com.elfekimuhammed.align;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Not exported: only the widgets' own buttons can reach it.
public class WidgetTap extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        String op = intent.getStringExtra("op"), id = intent.getStringExtra("id");
        if ("rate".equals(op)) Widgets.rateTap(c, id, intent.getIntExtra("v", 0));
        else if ("step".equals(op)) Widgets.stepTap(c, intent.getStringExtra("stack"), id);
        else if ("nav".equals(op)) Widgets.navTap(c, intent.getIntExtra("v", 0));
        else if ("ask".equals(op)) Widgets.askTap(c, id, intent.getIntExtra("v", 0) == 1, intent.getStringExtra("why"));
        else AlignWidget.toggle(c, intent.getIntExtra("i", -1), id);
    }
}
