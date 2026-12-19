package com.elfekimuhammed.align;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Not exported: only the widget's own buttons can reach it.
public class WidgetTap extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        AlignWidget.toggle(c, intent.getIntExtra("i", -1), intent.getStringExtra("id"));
    }
}
