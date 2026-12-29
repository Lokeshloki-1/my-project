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

    private int callState() throws Exception {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("mCallState=(\\d)").matcher(shell("dumpsys telephony.registry"));
        int most = 0;
        while (m.find()) most = Math.max(most, Integer.parseInt(m.group(1)));
        return most;
    }

    private String shell(String command) throws Exception {
        ParcelFileDescriptor out = device.getUiAutomation().executeShellCommand(command);
        return Gemini.read(new ParcelFileDescriptor.AutoCloseInputStream(out));
    }

    private void picture(String name) throws Exception { shell("screencap -p /sdcard/Pictures/" + name + ".png"); }

    private void say(String... guesses) {
        device.runOnMainSync(() -> MarkService.current.hear(Arrays.asList(guesses), false));
    }

    private void addContact(String name, String number) throws Exception {
        String at = "--uri content://com.android.contacts/";
        shell("content insert " + at + "raw_contacts --bind account_type:n: --bind account_name:n:");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("_id=(\\d+)").matcher(shell("content query " + at + "raw_contacts --projection _id"));
        int id = 0;
        while (m.find()) id = Math.max(id, Integer.parseInt(m.group(1)));
        for (String d : new String[]{"name --bind data1:s:" + name, "phone_v2 --bind data1:s:" + number})
            shell("content insert " + at + "data --bind raw_contact_id:i:" + id + " --bind mimetype:s:vnd.android.cursor.item/" + d);
    }

    /** What the ear makes of a clip: null if his name was not heard. */
    private String heardIn(String clip) throws Exception {
        byte[] all = new byte[600000];
        int size = 0;
        try (java.io.InputStream in = device.getContext().getAssets().open(clip + ".wav")) { for (int n; (n = in.read(all, size, all.length - size)) > 0; ) size += n; }
        java.nio.ShortBuffer sound = java.nio.ByteBuffer.wrap(all, 44, size - 44).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer();
        try (Ear.Hearing ear = new Ear.Hearing()) {
            short[] some = new short[3200];
            while (sound.hasRemaining()) {
                int n = Math.min(some.length, sound.remaining());
                sound.get(some, 0, n);
                String what = ear.hear(some, n);
                if (what != null) return what;
            }
        }
        return null;
    }

    private void whileMusicPlays() throws Exception {
        device.runOnMainSync(() -> MarkService.current.fetchEar());
        for (int i = 0; i < 240 && !Ear.isReady(); i++) SystemClock.sleep(500);
        assertTrue("the ear did not arrive", Ear.isReady());
        String a = heardIn("hey_mark"), b = heardIn("mark_next_song"), c = heardIn("other_talk");
        Log.i("MarkTest", "ear: hey_mark=" + a + " mark_next_song=" + b + " other_talk=" + c);
        assertEquals("", a);
        assertEquals("next", b);
        org.junit.Assert.assertNull(c);

        short[] tone = new short[44100];
        for (int i = 0; i < tone.length; i++) tone[i] = (short) (3000 * Math.sin(i * 2 * Math.PI * 440 / 44100));
        android.media.AudioTrack music = new android.media.AudioTrack.Builder().setTransferMode(android.media.AudioTrack.MODE_STATIC).setBufferSizeInBytes(tone.length * 2)
            .setAudioFormat(new android.media.AudioFormat.Builder().setSampleRate(44100).setEncoding(android.media.AudioFormat.ENCODING_PCM_16BIT).setChannelMask(android.media.AudioFormat.CHANNEL_OUT_MONO).build()).build();
        music.write(tone, 0, tone.length);
        music.setLoopPoints(0, tone.length, -1);
        music.play();
        for (int i = 0; i < 40 && !MarkService.current.ear.isOn(); i++) SystemClock.sleep(250);
        SystemClock.sleep(6000);
        Log.i("MarkTest", "music on: " + MarkService.current.state + " ear on: " + MarkService.current.ear.isOn());
        assertTrue("the ear is not listening while music plays", MarkService.current.ear.isOn());
        assertEquals(MarkService.State.MUSIC, MarkService.current.state);
        device.runOnMainSync(() -> MarkService.current.called(""));
        boolean listens = false;
        for (int i = 0; i < 20 && !listens; i++) { SystemClock.sleep(200); listens = MarkService.current.state == MarkService.State.LISTENING || MarkService.current.state == MarkService.State.HEARING; }
        Log.i("MarkTest", "after his name: " + MarkService.current.state);
        assertTrue("he does not listen after his name", listens);
        for (int i = 0; i < 60 && !MarkService.current.ear.isOn(); i++) SystemClock.sleep(250); // nobody spoke: back to waiting
        assertTrue("the ear did not come back", MarkService.current.ear.isOn());
        device.runOnMainSync(() -> MarkService.current.called(Ear.SPEECH));
        SystemClock.sleep(1500);
        assertTrue("speech did not make him listen", !MarkService.current.ear.isOn());
        music.stop();
        music.release();
        SystemClock.sleep(2000);
    }

    private void replied(String part) {
        for (int i = 0; i < 20 && !MarkService.current.reply.contains(part); i++) SystemClock.sleep(250);
        assertTrue(MarkService.current.reply, MarkService.current.reply.contains(part));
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
        for (String p : new String[]{"RECORD_AUDIO", "POST_NOTIFICATIONS", "READ_CONTACTS", "CALL_PHONE"}) shell("pm grant " + c.getPackageName() + " android.permission." + p);
        addContact("Amma", "5550100");
        addContact("அப்பா", "5550101");
        shell("appops set " + c.getPackageName() + " SYSTEM_ALERT_WINDOW allow");
        c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        for (int i = 0; i < 40 && MarkService.current == null; i++) SystemClock.sleep(500);
        assertNotNull("the microphone did not turn on by itself", MarkService.current);
        SystemClock.sleep(3000);
        assertTrue(MarkService.current.onScreen);
        picture("1");

        whileMusicPlays();

        say("Settings open pannu");
        waitFor("com.android.settings");
        SystemClock.sleep(6000);

        say("mark chrome open pannu"); // while another app is in front
        waitFor("com.android.chrome");

        say("Chrome la Ajith Kumar search pannu");
        replied("Searching Google for ajith kumar");
        SystemClock.sleep(9000);
        picture("2");
        say("gold rate today"); // in Chrome, without his name and without a key
        replied("Searching Google for gold rate today");
        waitFor("com.android.chrome");
        SystemClock.sleep(3000);
        say("Google Ajith Kumar");
        replied("Searching Google for ajith kumar");
        say("volume 40");
        replied("Volume 40 percent");
        say("gallery open pannu");
        replied("Opening");
        say("mark zzzz open pannu");
        replied("zzzz");
        say("hey mark");
        replied("Tell me");
        SystemClock.sleep(3000);
        say("அப்பாவுக்கு கால் பண்ணு"); // understood and found, but stopped by a touch
        replied("அப்பா");
        picture("4");
        device.runOnMainSync(() -> MarkService.current.listenNow());
        SystemClock.sleep(4000);
        assertEquals("the touch did not stop the call", android.telephony.TelephonyManager.CALL_STATE_IDLE, callState());
        say("amma ku call pannu");
        replied("Calling Amma");
        for (int i = 0; i < 40 && callState() == 0; i++) SystemClock.sleep(500);
        SystemClock.sleep(3000);
        Log.i("MarkTest", "call state " + callState() + " " + inFront() + " spoken: " + MarkService.current.timesSpoken + " " + MarkService.current.state);
        picture("5");
        assertEquals(android.telephony.TelephonyManager.CALL_STATE_OFFHOOK, callState());
        shell("input keyevent KEYCODE_ENDCALL");
        SystemClock.sleep(4000);

        say("YouTube la poita paly songs");
        waitFor("com.google.android.youtube");
        android.media.AudioManager audio = c.getSystemService(android.media.AudioManager.class);
        boolean sound = false;
        for (int i = 0; i < 60 && !(sound = audio.isMusicActive()); i++) SystemClock.sleep(500);
        SystemClock.sleep(4000);
        Log.i("MarkTest", "after play songs: " + inFront() + " reply: " + MarkService.current.reply + " sound: " + sound);
        picture("3");
        assertEquals("Playing " + Commands.ANY_SONGS, MarkService.current.reply);
        say("Anirudh songs"); // in YouTube, without his name
        replied("Playing anirudh songs");
        SystemClock.sleep(8000);
        say("mark scroll pannu");
        replied("can not touch");
        assertTrue("he did not speak", MarkService.current.timesSpoken > 0);
    }
}
