package com.mark.assistant;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.Arrays;

/** Runs the real app on a real Android. Only the ears are replaced: the heard words are handed over by the test. */
@RunWith(AndroidJUnit4.class)
public class OnDeviceTest {
    private final Instrumentation device = InstrumentationRegistry.getInstrumentation();

    private String shell(String command) throws Exception {
        ParcelFileDescriptor out = device.getUiAutomation().executeShellCommand(command);
        return Gemini.read(new ParcelFileDescriptor.AutoCloseInputStream(out));
    }

    private void picture(String name) throws Exception { shell("screencap -p /sdcard/Pictures/" + name + ".png"); }

    private void say(String... guesses) {
        device.runOnMainSync(() -> MarkService.current.hear(Arrays.asList(guesses), false));
    }

    private String inFront() throws Exception {
        for (String line : shell("dumpsys activity activities").split("\n")) if (line.contains("ResumedActivity")) return line.trim();
        return "";
    }

    private void waitFor(String app) throws Exception {
        for (int i = 0; i < 40 && !inFront().contains(app); i++) SystemClock.sleep(500);
        Log.i("MarkTest", "in front: " + inFront());
        assertTrue(app + " is not in front: " + inFront(), inFront().contains(app));
    }

    @Test public void doesWhatItHears() throws Exception {
        Context c = device.getTargetContext();
        for (String p : new String[]{"RECORD_AUDIO", "POST_NOTIFICATIONS"}) shell("pm grant " + c.getPackageName() + " android.permission." + p);
        shell("appops set " + c.getPackageName() + " SYSTEM_ALERT_WINDOW allow");
        c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        for (int i = 0; i < 40 && MarkService.current == null; i++) SystemClock.sleep(500);
        assertNotNull("the microphone did not turn on by itself", MarkService.current);
        SystemClock.sleep(3000);
        assertTrue(MarkService.current.onScreen);
        picture("1");

        say("Settings open pannu");
        waitFor("com.android.settings");
        SystemClock.sleep(6000);
        picture("2");

        say("mark chrome open pannu"); // while another app is in front
        waitFor("com.android.chrome");

        say("volume 40");
        assertEquals("Volume 40 percent", MarkService.current.reply);

        say("YouTube la poita paly songs");
        waitFor("com.google.android.youtube");
        android.media.AudioManager audio = c.getSystemService(android.media.AudioManager.class);
        boolean sound = false;
        for (int i = 0; i < 60 && !(sound = audio.isMusicActive()); i++) SystemClock.sleep(500);
        SystemClock.sleep(4000);
        Log.i("MarkTest", "after play songs: " + inFront() + " reply: " + MarkService.current.reply + " sound: " + sound);
        picture("3");
        assertEquals("Playing " + Commands.ANY_SONGS, MarkService.current.reply);
        SystemClock.sleep(10000);
        Log.i("MarkTest", "later: " + MarkService.current.state + " sound: " + audio.isMusicActive());
        picture("4");
    }
}
