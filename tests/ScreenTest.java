package com.elfekimuhammed.align;
import java.time.*;
public class ScreenTest {
    public static void main(String[] args) {
        ScreenTotals t = new ScreenTotals(ZoneOffset.UTC);
        long midnight = Instant.parse("2026-01-01T00:00:00Z").toEpochMilli();
        t.accept(15, midnight - 60000);
        t.accept(15, midnight - 50000);
        t.accept(18, midnight + 100);
        t.accept(16, midnight + 120000);
        t.accept(15, midnight + 180000);
        t.accept(27, midnight + 360000);
        t.close(midnight + 600000);
        assert t.duration.get(LocalDate.parse("2025-12-31")) == 60000L;
        assert t.duration.get(LocalDate.parse("2026-01-01")) == 120000L;
        assert t.unlocks.get(LocalDate.parse("2026-01-01")) == 1;
    }
}
