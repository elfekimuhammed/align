package com.elfekimuhammed.align;

import java.time.*;
import java.util.*;

// Event types are Android UsageEvents.Event constants. Do not persist app identifiers.
final class ScreenTotals {
    static final int ON = 15, OFF = 16, UNLOCK = 18, SHUTDOWN = 26, STARTUP = 27;
    final Map<LocalDate, Long> duration = new HashMap<>();
    final Map<LocalDate, Integer> unlocks = new HashMap<>();
    // Minutes after midnight of each unlock, for "phone unlocked between" links.
    final Map<LocalDate, List<Integer>> unlockTimes = new HashMap<>();
    final ZoneId zone;
    private long start = -1;
    ScreenTotals(ZoneId zone) { this.zone = zone; }
    private LocalDate day(long t) { return Instant.ofEpochMilli(t).atZone(zone).toLocalDate(); }
    void accept(int type, long time) {
        if (type == ON && start < 0) start = time;
        if (type == OFF || type == SHUTDOWN) close(time);
        if (type == STARTUP) start = -1;
        if (type == UNLOCK) {
            LocalDate d = day(time);
            unlocks.put(d, unlocks.getOrDefault(d, 0) + 1);
            LocalTime t = Instant.ofEpochMilli(time).atZone(zone).toLocalTime();
            unlockTimes.computeIfAbsent(d, k -> new ArrayList<>()).add(t.getHour() * 60 + t.getMinute());
        }
    }
    void close(long end) {
        while (start >= 0 && start < end) {
            LocalDate d = day(start);
            long next = Math.min(end, d.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli());
            duration.put(d, duration.getOrDefault(d, 0L) + next - start);
            start = next;
        }
        start = -1;
    }
}
