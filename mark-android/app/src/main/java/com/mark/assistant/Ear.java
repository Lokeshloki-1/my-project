package com.mark.assistant;

import android.annotation.SuppressLint;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.function.Consumer;

/**
 * A small ear that waits for "Hey Mark" while a video or song plays. It works on the device, sends nothing anywhere, and does not stop the sound.
 * (Android's own recogniser hears far more, but it pauses whatever plays each time it starts.)
 */
final class Ear {
    private static final String FROM = "https://raw.githubusercontent.com/alphacep/vosk-android-demo/a5e58ec399135f78325bd3e289849fc3fb57ce96/models/src/main/assets/model-en-us/";
    static final int MEGABYTES = 71;
    /** The files of the speech model (Apache licence) with their SHA-256. */
    private static final String[] FILES = {
        "am/final.mdl", "75370a0137f9daf8f469dedd7daa4513ae7a621f03240c6e512e2b50b656a7b6",
        "conf/mfcc.conf", "1e2228006d01d805ad1c267fee9f79709ca87ac51bd82b0e3f5c69ba543f0fc4",
        "conf/model.conf", "8f14cb1eeb07c762c371db648c6be688d347236155ca0f64fb13b6567a8ce81f",
        "graph/Gr.fst", "023c8b7e30704a9e37765c635c252e608a02f361235bf94abdcf2a5225d85b20",
        "graph/HCLr.fst", "5caafba3081e1646545ac6bff0dd7a318e53dcbdc86f237909ce1d2ac1293d34",
        "graph/disambig_tid.int", "9ad87cc166d0998f08f758f47a6223a120dfffcbee805c4849c3aa5e6bb3c0fc",
        "graph/phones/word_boundary.int", "da199d9c991e0e84681ddbb34627b915b26302d50a8fdaa23c51e2bc3a50b5c3",
        "ivector/final.dubm", "8c5d7dd69d2122313baaf19f61f35dd3fa18b70c62ac0687e311e1c46e6daca7",
        "ivector/final.ie", "3f37faf90c375b9e4740b569398b5829ed9cc07d19be6d441f72c3b71d7efcc6",
        "ivector/final.mat", "ddd83586dc5f928cda8738b922c85ffe38fc789cb5f9151a712ca12f37265382",
        "ivector/global_cmvn.stats", "33be09afcc80059847a275c3d043b51f1ab954c7c2438ddbbf4745e8ba144ff9",
        "ivector/online_cmvn.conf", "a2f3571754b64297cb7efb2e7ca3df61995c5a45fcbb97188f90613552bb2dfe",
        "ivector/splice.conf", "9f0c5f7c82d18eaf25d8bce470efa9f7741f88411fe428774bc0a9bb69a24756"};
    // Other words to choose from, so that "market", "heart" or "hey, march" are not taken for his name
    private static final String WORDS = "a about after again all am and any arc are arm army around art away baby back bark be beat because been before big black blue body boy break bring but "
        + "by call came can car card cause change channel chart check clock close come comment could cry dance dancing dark dart day dear denmark did do does "
        + "done door down dream dreams each end eye eyes face fall far fast feel fire first five floor fly follow for forever four free from game get girl give "
        + "go going gone good got great guy ha had hail hair hand hands happy hard has hate have haven hay he head hear heart hearts heat hello help her here hey "
        + "hi high him his hold home hot how i if in into is it its jump just keep kiss know la lark last leave left let life light like little live long look "
        + "love ma mack mad made make mama man many map march marcus mark's marked market markets marking marks mars marsh may me mick mike mind mine mock mom "
        + "moment money moon more morning mother move much muck music must my name need never new next night no not nothing now number of off oh okay old on one "
        + "only open or other our out over own park parks part pause pay people place play please put rain ready really red remark remarks remember rest right "
        + "road rock roll run said same save say see seven shake share shark she should show side sing six skin sky sleep slow smart so some somebody something "
        + "song soon spark sparks stand star stars start stay still stop story street strong subscribe such sun sure sweet take talk tell than that the their "
        + "them then there these they thing things think this three through time to today together told tomorrow tonight too took top touch true try turn two "
        + "under until up us very video volume wait walk want was watch water way we welcome well went were what when where which while who why will wind with "
        + "without woman word work world would yeah year yes yesterday you young your ";
    private static final String[] PAIRS = {"hey are", "hey i", "hey look", "hey look at", "hey ma", "hey mama", "hey man", "hey march", "hey market", "hey may", "hey mike", "hey mom", "hey much", "hey my", "hey what", "hey you",
        "hey mark", "hi mark", "ok mark", "okay mark", "mark next song", "mark next", "mark stop", "mark pause", "mark volume up", "mark volume down", "mark play"};

    private static Model model;
    private final Consumer<String> called; // gets the command, or "" for the name alone; from the ear's own thread
    private volatile boolean on;
    private Thread thread;

    Ear(Consumer<String> called) { this.called = called; }

    /** What is reported when somebody speaks, whatever the words are. */
    static final String SPEECH = "?";
    volatile boolean anySpeech = true;

    static boolean isReady() { return model != null; }
    static boolean isHere(Context c) { return new File(c.getFilesDir(), "ear/ready").exists(); }

    /** Fetches the model once and loads it. Call from a background thread. */
    static void prepare(Context c, Consumer<Integer> percent) throws Exception {
        File dir = new File(c.getFilesDir(), "ear");
        if (!isHere(c)) {
            long done = 0;
            for (int i = 0; i < FILES.length; i += 2) {
                File f = new File(dir, FILES[i]), part = new File(dir, "part");
                if (f.exists()) { done += f.length(); continue; } // finished files are kept if the internet breaks off
                f.getParentFile().mkdirs();
                MessageDigest sum = MessageDigest.getInstance("SHA-256");
                HttpURLConnection h = (HttpURLConnection) new URL(FROM + FILES[i]).openConnection();
                h.setConnectTimeout(10000); h.setReadTimeout(30000);
                try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    byte[] some = new byte[65536];
                    for (int n; (n = in.read(some)) > 0; ) { out.write(some, 0, n); sum.update(some, 0, n); done += n; percent.accept((int) Math.min(99, done / (MEGABYTES * 10000L))); }
                } finally { h.disconnect(); }
                StringBuilder hex = new StringBuilder();
                for (byte b : sum.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equals(FILES[i + 1]) || !part.renameTo(f)) { part.delete(); throw new IllegalStateException("bad file " + FILES[i]); }
            }
            new File(dir, "ready").createNewFile();
        }
        if (model == null) model = new Model(dir.getPath());
    }

    boolean isOn() { return on; }

    void start() {
        if (on || model == null && !anySpeech) return;
        on = true;
        thread = new Thread(this::listen, "ear");
        thread.start();
    }

    /** Returns when the microphone is free again. */
    void stop() {
        on = false;
        Thread t = thread;
        thread = null;
        if (t != null && t != Thread.currentThread()) try { t.join(800); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    @SuppressLint("MissingPermission")
    private void listen() {
        AudioRecord mic = null;
        AcousticEchoCanceler echo = null;
        AutomaticGainControl gain = null;
        try (Hearing hearing = model == null ? null : new Hearing()) {
            Jump jump = new Jump();
            // This source takes the tablet's own sound out of what the microphone hears, where the tablet can do that
            mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, 16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, 32000);
            if (AcousticEchoCanceler.isAvailable() && (echo = AcousticEchoCanceler.create(mic.getAudioSessionId())) != null) echo.setEnabled(true);
            if (AutomaticGainControl.isAvailable() && (gain = AutomaticGainControl.create(mic.getAudioSessionId())) != null) gain.setEnabled(false); // it would hide who is louder
            mic.startRecording();
            short[] some = new short[3200];
            while (on) {
                int n = mic.read(some, 0, some.length);
                if (n <= 0) break;
                String what = hearing == null ? null : hearing.hear(some, n);
                for (int i = 0; i + Jump.FRAME <= n; i += Jump.FRAME) if (jump.hears(some, i, Jump.FRAME) && anySpeech && what == null) what = SPEECH;
                if (what != null && on) { on = false; mic.stop(); called.accept(what); }
            }
        } catch (Exception | UnsatisfiedLinkError e) { Log.w(MarkService.TAG, "ear: " + e); } finally {
            if (echo != null) echo.release();
            if (gain != null) gain.release();
            if (mic != null) mic.release();
            on = false;
        }
    }

    /** Finds the name in a stream of sound, a fifth of a second at a time. */
    static final class Hearing implements AutoCloseable {
        private final Recognizer words;
        private String before = "";
        private int looks;

        Hearing() throws Exception {
            JSONArray all = new JSONArray();
            for (String w : WORDS.trim().split(" +")) all.put(w);
            for (String w : PAIRS) all.put(w);
            words = new Recognizer(model, 16000, all.put("[unk]").toString());
            words.setWords(true);
        }

        /** Null while he is not called. */
        String hear(short[] sound, int n) throws Exception {
            if (words.acceptWaveForm(sound, n)) {
                looks = 0; before = "";
                JSONObject o = new JSONObject(words.getResult());
                String what = Commands.calledIn(o.optString("text"));
                if (what == null) return null;
                JSONArray each = o.optJSONArray("result");
                double sure = 0;
                for (int i = 0; each != null && i < each.length(); i++) if (each.getJSONObject(i).optString("word").equals("mark")) sure = Math.max(sure, each.getJSONObject(i).optDouble("conf"));
                return sure >= .7 ? what : null;
            }
            String what = Commands.calledIn(new JSONObject(words.getPartialResult()).optString("partial"));
            looks = what == null ? 0 : what.equals(before) ? looks + 1 : 1;
            before = what == null ? "" : what;
            if (looks < 4) return null; // wait a moment: a command may follow, or the guess may change
            looks = 0;
            words.reset();
            return what;
        }

        @Override public void close() { words.close(); }
    }
}
