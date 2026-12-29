package com.mark.assistant;

import java.util.Arrays;

/** Notices that somebody near the tablet speaks over a playing video: the microphone gets clearly louder than the video has been in the last 20 seconds. */
final class Jump {
    static final int FRAME = 1600; // a tenth of a second
    private static final double CALM = 2, MOST = 8;
    private static double margin = CALM; // decibels; grows when he was disturbed for nothing

    private final double[] past = new double[200];
    private int count;
    private boolean before, before2;

    static void wasNothing() { margin = Math.min(MOST, margin + 1.5); }
    static void wasRight() { margin = CALM; }

    boolean hears(short[] sound, int from, int n) {
        double power = 1;
        for (int i = from; i < from + n; i++) power += (double) sound[i] * sound[i] / n;
        double level = 10 * Math.log10(power);
        int have = Math.min(count, past.length);
        boolean loud = false;
        if (have >= 50) {
            double[] sorted = Arrays.copyOf(past, have);
            Arrays.sort(sorted);
            loud = level > Math.max(sorted[(int) (.97 * (have - 1))], sorted[have - 1] - 3) + margin && level > 35;
        }
        past[count++ % past.length] = level;
        boolean speaks = loud && (before || before2);
        before2 = before;
        before = loud;
        return speaks;
    }
}
