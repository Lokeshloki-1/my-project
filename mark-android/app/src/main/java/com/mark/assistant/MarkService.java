package com.mark.assistant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.icu.text.Transliterator;
import android.os.BatteryManager;
import android.provider.ContactsContract;
import android.telephony.TelephonyManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.AlarmClock;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.DateFormat;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Listens again and again, also while other apps are open, and does what it hears. */
public final class MarkService extends Service implements RecognitionListener {
    enum State {
        OFF(0xFF6D768C, "Microphone off"), LISTENING(0xFF7FD4FF, "Listening"), HEARING(0xFF7FD4FF, "Hearing you"), THINKING(0xFFFFB14A, "Thinking"),
        SPEAKING(0xFFFFB14A, "Speaking"), MUSIC(0xFF4FA3BF, "Waiting while sound plays"), CALL(0xFF6D768C, "On a call");
        final int colour; final String label;
        State(int colour, String label) { this.colour = colour; this.label = label; }
    }

    static MarkService current;
    static final String TAG = "Mark", CHANNEL = "listening", STOP = "stop";

    final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Deque<String[]> history = new ArrayDeque<>();
    State state = State.OFF;
    float loudness;
    String heard = "", reply = "";
    boolean onScreen;          // Mark's own screen is in front
    Runnable changed = () -> { };

    private SharedPreferences saved;
    private AudioManager audio;
    private SpeechRecognizer ears;
    private TextToSpeech voice;
    private boolean voiceReady, listening, thinking, speaking, asked, muted;
    private long notBefore, startedAt;
    private int soundTicks;
    boolean soundOn;
    private View bubble;
    private String waiting;           // to be said once the voice is ready
    private Runnable question;        // what a "yes" will do
    private long questionUntil;
    int timesSpoken;
    Ear ear;
    String earNote = "";              // what is shown while the ear is fetched
    private final Deque<String> diary = new ArrayDeque<>(); // what happened lately, only in memory
    private long keyAsked;
    private boolean bySpeech;         // the video was paused because somebody spoke
    private boolean fetching, resume, inYoutube, inBrowser; // resume: Mark paused the song only to listen

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        current = this;
        saved = getSharedPreferences("mark", MODE_PRIVATE);
        audio = getSystemService(AudioManager.class);
        voice = new TextToSpeech(this, status -> main.post(() -> {
            voiceReady = status == TextToSpeech.SUCCESS;
            Log.i(TAG, "voice ready: " + voiceReady);
            if (voiceReady && waiting != null) speak(waiting, waiting);
            waiting = null;
        }));
        if (saved.getBoolean("muted", false)) { muted = true; quiet(false); } // Android closed Mark while he listened: give the sound back
        voice.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { main.post(() -> { timesSpoken++; spoken(); }); }
            @Override public void onError(String id) { main.post(() -> spoken()); }
        });
        ear = new Ear(what -> main.post(() -> called(what)));
        if (Ear.isHere(this) || !getSystemService(ConnectivityManager.class).isActiveNetworkMetered()) fetchEar();
        main.post(this::tick);
    }

    /** About 70 MB, once. By itself only on Wi-Fi. */
    void fetchEar() {
        if (fetching || Ear.isReady()) return;
        fetching = true;
        new Thread(() -> {
            String note = "";
            try { Ear.prepare(this, p -> main.post(() -> { String n = "Getting the ear for \"Hey Mark\": " + p + "%"; if (fetching && !n.equals(earNote)) { earNote = n; changed.run(); } })); }
            catch (Exception | UnsatisfiedLinkError e) { Log.w(TAG, "ear not ready: " + e); note = "The ear for \"Hey Mark\" is not here yet. It needs the internet once."; }
            String end = note;
            Log.i(TAG, "ear ready: " + Ear.isReady());
            main.post(() -> { fetching = false; earNote = end; changed.run(); });
        }, "fetch").start();
    }

    void remember(String what) {
        Log.i(TAG, what);
        diary.addLast(DateFormat.getTimeInstance(DateFormat.MEDIUM, Locale.UK).format(new Date()) + "  " + what);
        if (diary.size() > 40) diary.removeFirst();
    }

    /** For finding faults: shown in Settings. */
    String report() {
        PowerManager power = getSystemService(PowerManager.class);
        return "Tablet: " + Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE
            + "\nOver other apps: " + (Settings.canDrawOverlays(this) ? "allowed" : "NOT allowed") + "\nBattery: " + (power.isIgnoringBatteryOptimizations(getPackageName()) ? "may stay awake" : "Android may stop Mark")
            + "\nEar for Hey Mark: " + (Ear.isReady() ? "ready" : "not here yet") + "\nEcho canceller: " + (android.media.audiofx.AcousticEchoCanceler.isAvailable() ? "yes" : "no")
            + "\nVoice: " + (voiceReady ? "ready" : "NOT ready") + "\nGemini key: " + (saved.getString("key", "").isEmpty() ? "none" : "saved") + "\n\n" + String.join("\n", diary);
    }

    /** The small ear heard his name, or somebody speaking, while something plays. */
    void called(String command) {
        if (current != this || !soundOn) return;
        remember(command.equals(Ear.SPEECH) ? "somebody speaks over the sound: pause and listen" : "called over the sound: Mark " + command);
        if (command.equals(Ear.SPEECH)) { listenNow(); bySpeech = true; return; }
        heard = "Mark " + command;
        if (command.isEmpty()) listenNow();
        else if (command.startsWith("volume")) run("volume", command.substring(7), "");
        else run("media", command.equals("next") ? "next" : "pause", "");
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && STOP.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL, "Listening", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, MarkService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Mark is listening")
            .setContentText("Say: Mark, YouTube open pannu").setContentIntent(open).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Turn microphone off", stop).build()).build();
        if (Build.VERSION.SDK_INT >= 30) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE); else startForeground(1, n);
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        quiet(false);
        if (ears != null) ears.destroy();
        ear.stop();
        voice.shutdown();
        work.shutdownNow();
        showBubble(false);
        current = null;
        state = State.OFF;
        changed.run();
    }

    // ---------- listening ----------
    private void tick() {
        main.postDelayed(this::tick, 400);
        long now = SystemClock.elapsedRealtime();
        // While a song or video plays, listening would stop it and hear the singer. So Mark waits, until it ends or his circle is touched.
        soundTicks = audio.isMusicActive() && !speaking ? soundTicks + 1 : 0;
        boolean call = audio.getMode() == AudioManager.MODE_IN_CALL || audio.getMode() == AudioManager.MODE_IN_COMMUNICATION || audio.getMode() == AudioManager.MODE_RINGTONE;
        boolean sound = call || soundTicks >= 2 && !asked;
        if (listening && (sound || now - startedAt > 20000)) restart(sound ? 0 : 300);
        soundOn = sound && !call;
        boolean screenOn = getSystemService(PowerManager.class).isInteractive();
        ear.anySpeech = saved.getBoolean("pauseForSpeech", true);
        boolean free = !listening && !thinking && !speaking && screenOn;
        if (free && soundOn && (Ear.isReady() || ear.anySpeech)) ear.start(); else if (ear.isOn() && !(free && soundOn)) ear.stop();
        if (free && !sound && now >= notBefore) listen();
        if (sound || !screenOn) quiet(false);
        show(call ? State.CALL : thinking ? State.THINKING : speaking ? State.SPEAKING : sound ? State.MUSIC : listening && state == State.HEARING ? State.HEARING : State.LISTENING);
        showBubble(!onScreen && Settings.canDrawOverlays(this));
    }

    private void listen() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            notBefore = Long.MAX_VALUE;
            tell("This device has no speech recognition. Install or turn on the Google app.", "இந்த டேப்லெட்ல பேச்சை புரிஞ்சுக்கிற வசதி இல்ல. Google app-ஐ on பண்ணுங்க.");
            return;
        }
        if (ears == null) { ears = SpeechRecognizer.createSpeechRecognizer(this); ears.setRecognitionListener(this); }
        ear.stop();
        String language = saved.getString("language", "en-IN");
        listening = true;
        startedAt = SystemClock.elapsedRealtime();
        quiet(!asked); // when he was called, Android's beep is the sign to speak
        ears.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3).putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName()));
    }

    /** The recogniser beeps at each start and end. Mark starts it all the time, so the beeps are kept silent. */
    private void quiet(boolean on) {
        if (on == muted || on && audio.isStreamMute(AudioManager.STREAM_MUSIC)) return;
        try {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
            muted = on;
            saved.edit().putBoolean("muted", on).commit();
        } catch (SecurityException e) { Log.w(TAG, "volume can not change now"); }
    }

    private void restart(long wait) {
        if (ears != null) { ears.destroy(); ears = null; }
        listening = false;
        loudness = 0;
        notBefore = SystemClock.elapsedRealtime() + wait;
    }

    /** The circle was touched: stop the song and listen now. */
    void listenNow() {
        voice.stop(); speaking = false;
        main.removeCallbacksAndMessages("call"); // a touch also stops a call that is about to start
        ear.stop();
        if (audio.isMusicActive()) { media(KeyEvent.KEYCODE_MEDIA_PAUSE); resume = true; }
        asked = true;
        soundTicks = 0;
        if (!listening) notBefore = SystemClock.elapsedRealtime() + 300;
    }

    /** Nothing more to do or say: let the song go on, if it was paused only to listen. */
    private void goOn() {
        if (!resume || asked || thinking || question != null) return;
        resume = false;
        media(KeyEvent.KEYCODE_MEDIA_PLAY);
    }

    @Override public void onReadyForSpeech(Bundle b) { }
    @Override public void onBeginningOfSpeech() { show(State.HEARING); }
    @Override public void onRmsChanged(float db) { loudness = Math.max(0, Math.min(1, db / 10)); }
    @Override public void onBufferReceived(byte[] b) { }
    @Override public void onEndOfSpeech() { loudness = 0; }
    @Override public void onEvent(int type, Bundle b) { }
    @Override public void onPartialResults(Bundle b) {
        List<String> words = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (words != null && !words.isEmpty() && !words.get(0).isEmpty()) { heard = words.get(0); reply = ""; show(State.HEARING); changed.run(); }
    }
    @Override public void onResults(Bundle b) {
        List<String> words = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        listening = false; loudness = 0; notBefore = SystemClock.elapsedRealtime() + 150;
        boolean wasAsked = asked;
        asked = false;
        show(State.LISTENING);
        if (words != null && !words.isEmpty()) hear(words, wasAsked); else goOn();
    }
    @Override public void onError(int error) {
        if (error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) remember("recogniser error " + error);
        else Log.i(TAG, "recogniser: " + error);
        if (bySpeech) { bySpeech = false; Jump.wasNothing(); }
        boolean wasAsked = asked;
        asked = false;
        if (wasAsked && error != SpeechRecognizer.ERROR_RECOGNIZER_BUSY) main.postDelayed(this::goOn, 300);
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH: case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                listening = false; loudness = 0; notBefore = SystemClock.elapsedRealtime() + 150; break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                restart(5000); reply = "I may not use the microphone. Allow it for Mark, and for the Google app, in Android settings."; changed.run(); break;
            case SpeechRecognizer.ERROR_NETWORK: case SpeechRecognizer.ERROR_NETWORK_TIMEOUT: case SpeechRecognizer.ERROR_SERVER:
                restart(3000); reply = "Speech recognition needs the internet."; changed.run(); break;
            case 12: case 13: // the language is not there
                restart(5000); reply = "This device can not recognise this language yet. Choose the other one."; changed.run(); break;
            default: restart(1000);
        }
    }

    // ---------- understanding ----------
    /** guesses: the best first. A guess that is a clear command wins over one that is not. */
    void hear(List<String> guesses, boolean wasAsked) {
        String best = guesses.get(0);
        remember("heard: " + best);
        if (bySpeech) { bySpeech = false; Jump.wasRight(); }
        boolean called = Commands.isCalled(best) || wasAsked, attentive = called || onScreen || !saved.getBoolean("nameOnly", false);
        if (question != null) {
            Runnable then = question;
            question = null;
            if (SystemClock.elapsedRealtime() < questionUntil) {
                if (Commands.isYes(best)) { heard = best; then.run(); return; }
                if (Commands.isNo(best)) { heard = best; tell("Okay, I will not.", "சரி, பண்ணல."); return; }
            }
        }
        String missing = null;
        if (inYoutube && !onScreen && Commands.needsTouch(best)) { heard = best; tell("I can not touch the screen inside YouTube yet.", "YouTube உள்ள screen-ஐ தொட எனக்கு இன்னும் முடியாது."); return; }
        for (String said : guesses) {
            if (!attentive && said.trim().split("\\s+").length > 7) continue; // talk or a TV in the room, not a command
            Commands.Act act = Commands.parse(said);
            if (act == null || act.name.equals("maybe") && !(attentive && find(act.target, 100) != null)) continue;
            if (act.name.equals("chat") && !attentive) continue;
            if (act.name.equals("open") && !canOpen(act.target) || act.name.endsWith("call") && !act.target.matches("\\+?\\d{3,}") && people(act.target).isEmpty()) {
                if (missing == null) missing = said;
                continue;
            }
            heard = said;
            changed.run();
            run(act.name.equals("maybe") ? "open" : act.name, act.target, "");
            return;
        }
        String google = Commands.withoutName(best);
        if (missing == null && google.matches("google \\S.*") && google.split(" ").length <= 8) { heard = best; run("search_google", google.substring(7), ""); return; } // no app is called that
        String title = inYoutube && !onScreen && missing == null ? Commands.titleIn(best, called) : null;
        if (title != null) { heard = best; run("play", title, ""); return; }
        heard = best;
        reply = "";
        changed.run();
        // With "only when I say Mark", other talk in the room is not sent anywhere
        if (Commands.withoutName(best).isEmpty()) { if (called) { asked = true; tell("Yes? Tell me.", "சொல்லுங்க."); } return; }
        if (missing != null && (attentive || Commands.parse(missing).name.equals("open"))) {
            Commands.Act act = Commands.parse(missing);
            if (saved.getString("key", "").isEmpty() || act.name.endsWith("call")) run(act.name, act.target, ""); else ask(missing); // Gemini may know the app's real name
        } else if (attentive) ask(best);
    }

    /** Asks Gemini one real question and says how it went. */
    void testGemini() {
        String key = saved.getString("key", "");
        if (key.isEmpty()) { tell("There is no Gemini key yet. Paste it in Settings.", "Gemini key இன்னும் இல்ல. Settings-ல paste பண்ணுங்க."); return; }
        thinking = true;
        note("Testing Gemini");
        work.execute(() -> {
            String en, ta;
            try {
                String said = Gemini.ask(key, "Mark, what is two plus three?", new ArrayDeque<>()).reply;
                en = "Gemini works. I asked what two plus three is, and it said: " + said;
                ta = "Gemini வேலை செய்யுது. இனி கேள்வி கேளுங்க.";
            } catch (Exception e) { en = ta = e instanceof IllegalStateException ? e.getMessage() : "Gemini gave no usable answer."; }
            String a = en, b = ta;
            main.post(() -> { thinking = false; remember("Gemini test: " + Gemini.trail); tell(a, b); });
        });
    }

    private void ask(String said) {
        String key = saved.getString("key", "");
        String plain = Commands.withoutName(said);
        if (key.isEmpty() && plain.split(" ").length <= 12 && (inBrowser && !onScreen || Commands.isQuestion(said) && (onScreen || Commands.isCalled(said)))) {
            run("search_google", plain, ""); // no key: Google can still show it
            return;
        }
        if (key.isEmpty()) {
            if (!Commands.isCalled(said) && !onScreen && SystemClock.elapsedRealtime() < keyAsked) { goOn(); return; } // do not say it again and again
            keyAsked = SystemClock.elapsedRealtime() + 90000; tell("I heard you, but I need your Gemini key to answer that. Add it in Settings.", "கேட்டுச்சு. ஆனா இதுக்கு பதில் சொல்ல Gemini key வேணும். Settings-ல add பண்ணுங்க."); return; }
        thinking = true;
        show(State.THINKING);
        Deque<String[]> before = new ArrayDeque<>(history);
        work.execute(() -> {
            Gemini.Answer a = new Gemini.Answer();
            try { a = Gemini.ask(key, said, before); } catch (Exception e) {
                String met = e.getClass().getSimpleName() + ": " + Gemini.trail;
                main.post(() -> remember("Gemini: " + met));
                a.reply = e instanceof IllegalStateException ? e.getMessage() : "Gemini gave no usable answer. Please try again.";
            }
            Gemini.Answer out = a;
            main.post(() -> {
                thinking = false;
                if (!out.reply.isEmpty()) { history.add(new String[]{said, out.reply}); if (history.size() > 8) history.remove(); }
                if (out.action.equals("none")) { if (!out.reply.isEmpty()) tell(out.reply, out.reply); else goOn(); } else run(out.action, out.target, out.reply);
            });
        });
    }

    // ---------- doing ----------
    void run(String name, String target, String say) {
        remember("do " + name + ": " + target);
        quiet(false);
        if (!name.matches("volume|time|date|battery|chat|none|alarm|timer")) resume = false; // the song ends, or is told what to do itself
        if (name.matches("open|play|search_.*|website|home|.*call")) inYoutube = name.equals("play") || name.equals("search_youtube") || Commands.plain(target).equals("youtube");
        if (name.matches("open|play|search_.*|website|home|.*call")) inBrowser = name.equals("search_google") || name.equals("website") || Commands.plain(target).matches("(google )?chrome|browser|google");
        switch (name) {
            case "open": open(target); break;
            case "play": play(target); break;
            case "search_google": go(chrome(web("https://www.google.com/search?q=" + enc(target))), "Searching Google for " + target, target + " Google-ல தேடுறேன்"); break;
            case "search_youtube": searchYoutube(target); break;
            case "call": case "whatsapp_call": case "video_call": call(name, target); break;
            case "chat":
                if (target.equals("hello")) tell("Hello! I am ready. What shall I do?", "வணக்கம்! நான் ரெடி. என்ன பண்ணட்டும்?");
                else if (target.equals("name")) tell("I am Mark, your assistant.", "நான் மார்க், உங்க assistant.");
                else tell("You are welcome!", "பரவாயில்ல!");
                break;
            case "battery":
                int charge = getSystemService(BatteryManager.class).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                tell("The battery is at " + charge + " percent.", "Battery " + charge + " percent இருக்கு."); break;
            case "date":
                Date today = new Date();
                tell("Today is " + DateFormat.getDateInstance(DateFormat.FULL, Locale.UK).format(today) + ".", "இன்னைக்கு " + DateFormat.getDateInstance(DateFormat.FULL, new Locale("ta", "IN")).format(today) + "."); break;
            case "website":
                String site = target.replaceFirst("^https?://", "");
                if (site.matches("(?i)([a-z0-9-]+\\.)+[a-z]{2,}(/\\S*)?")) go(web("https://" + site), "Opening " + site, site + " open பண்றேன்"); else tell("I do not know this website.", "இந்த website எனக்கு தெரியல.");
                break;
            case "volume": volume(target); break;
            case "media":
                media(target.equals("next") ? KeyEvent.KEYCODE_MEDIA_NEXT : target.equals("previous") ? KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    : target.equals("play") ? KeyEvent.KEYCODE_MEDIA_PLAY : KeyEvent.KEYCODE_MEDIA_PAUSE);
                notBefore = SystemClock.elapsedRealtime() + (target.equals("pause") ? 300 : 4000);
                if (target.equals("pause")) tell("Paused.", "நிறுத்திட்டேன்."); else note("Done"); break;
            case "home":
                if (audio.isMusicActive() && target.equals("close")) media(KeyEvent.KEYCODE_MEDIA_PAUSE);
                go(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), "Okay, home screen.", "சரி, home screen."); break;
            case "time":
                String now = DateFormat.getTimeInstance(DateFormat.SHORT, Locale.US).format(new Date());
                tell("It is " + now + ".", "இப்போ மணி " + now + "."); break;
            case "alarm": case "timer": clock(name, target); break;
            case "stop_listening": tell("Okay, microphone off.", "சரி, mic off."); main.postDelayed(this::stopSelf, 2500); break;
            default: tell(say.isEmpty() ? "I can not do that yet." : say, say.isEmpty() ? "அது என்னால இன்னும் பண்ண முடியாது." : say);
        }
    }

    ResolveInfo find(String target, int least) {
        PackageManager pm = getPackageManager();
        ResolveInfo best = null;
        int score = least - 1;
        for (ResolveInfo app : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            int fits = app.activityInfo.packageName.equals(getPackageName()) ? 0 : Commands.fits(target, app.loadLabel(pm).toString());
            if (fits > score) { score = fits; best = app; }
        }
        return best;
    }

    private static final String[] SITES = {"youtube", "www.youtube.com", "instagram", "www.instagram.com", "telegram", "web.telegram.org", "whatsapp", "web.whatsapp.com",
        "facebook", "www.facebook.com", "gmail", "mail.google.com", "google", "www.google.com", "maps", "maps.google.com", "twitter", "x.com", "linkedin", "www.linkedin.com",
        "netflix", "www.netflix.com", "amazon", "www.amazon.in", "flipkart", "www.flipkart.com", "spotify", "open.spotify.com", "github", "github.com"};

    private static String site(String target) {
        for (int i = 0; i < SITES.length; i += 2) if (SITES[i].equals(Commands.plain(target))) return SITES[i + 1];
        return null;
    }

    /** Parts of Android that are no app of their own, or whose app has another name on each make of tablet. */
    private Intent part(String target) {
        switch (Commands.plain(target).replace(" ", "").replaceAll("settings?$", "")) {
            case "": return new Intent(Settings.ACTION_SETTINGS);
            case "wifi": case "internet": return new Intent(Settings.ACTION_WIFI_SETTINGS);
            case "bluetooth": return new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
            case "display": case "brightness": return new Intent(Settings.ACTION_DISPLAY_SETTINGS);
            case "battery": return new Intent(Intent.ACTION_POWER_USAGE_SUMMARY);
            case "camera": return new Intent("android.media.action.STILL_IMAGE_CAMERA");
            case "phone": case "dialer": case "dialpad": return new Intent(Intent.ACTION_DIAL);
            case "gallery": case "photos": case "photo": return kind("GALLERY");
            case "calculator": return kind("CALCULATOR");
            case "calendar": return kind("CALENDAR");
            case "contacts": case "contact": return kind("CONTACTS");
            case "messages": case "message": case "sms": return kind("MESSAGING");
            case "email": case "mail": return kind("EMAIL");
            case "browser": return web("https://www.google.com");
            case "music": case "musicplayer": return kind("MUSIC");
            case "files": case "file": case "filemanager": case "myfiles": case "downloads": return new Intent("android.intent.action.VIEW_DOWNLOADS");
            case "clock": return new Intent(AlarmClock.ACTION_SHOW_ALARMS);
            case "maps": case "map": return kind("MAPS");
            default: return null;
        }
    }
    private static Intent kind(String name) { return Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, "android.intent.category.APP_" + name); }

    private boolean canOpen(String target) { return find(target, 60) != null || site(target) != null || part(target) != null || Commands.plain(target).matches("([a-z0-9-]+\\.)+[a-z]{2,}"); }

    private void open(String target) {
        ResolveInfo app = find(target, 60);
        String name = app == null ? target : app.loadLabel(getPackageManager()).toString();
        String en = "Opening " + name, ta = name + " open பண்றேன்";
        if (app != null) {
            go(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(app.activityInfo.packageName, app.activityInfo.name)
                .addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED), en, ta);
        } else if (part(target) != null) go(part(target), en, ta);
        else if (site(target) != null) go(web("https://" + site(target)), target + " is not installed, so I am opening its website", target + " app இல்ல, அதனால website open பண்றேன்");
        else if (canOpen(target)) go(web("https://" + Commands.plain(target)), en, ta);
        else tell("I found no app called " + target + " on this tablet.", target + "-ன்னு ஒரு app இந்த tablet-ல இல்ல.");
    }

    // ---------- calls ----------
    static final class Person { long id; String name, number; int fit; }

    private static String latin(String s) {
        if (Build.VERSION.SDK_INT < 29 || s.codePoints().allMatch(c -> c < 128)) return s;
        return Transliterator.getInstance("Any-Latin; Latin-ASCII").transliterate(s);
    }

    /** The contacts that fit a spoken name best. More than one if it can not be told which is meant. */
    private List<Person> people(String said) {
        List<Person> found = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return found;
        String[] want = {ContactsContract.CommonDataKinds.Phone.CONTACT_ID, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER};
        try (Cursor c = getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, want, null, null, ContactsContract.Data.IS_SUPER_PRIMARY + " DESC, " + ContactsContract.Data.IS_PRIMARY + " DESC")) {
            String name = latin(said);
            while (c != null && c.moveToNext()) {
                Person p = new Person();
                p.id = c.getLong(0); p.name = c.getString(1); p.number = c.getString(2);
                if (p.name == null || p.number == null) continue;
                p.fit = Commands.fitsPerson(name, latin(p.name));
                if (p.fit == 0 || !found.isEmpty() && found.get(0).fit > p.fit) continue;
                if (!found.isEmpty() && found.get(0).fit < p.fit) found.clear();
                if (found.stream().noneMatch(f -> f.id == p.id)) found.add(p);
            }
        }
        return found;
    }

    private void call(String how, String who) {
        if (who.matches("\\+?\\d{3,}")) {
            Person p = new Person();
            p.id = -1; p.name = who.replaceAll("(\\d)(?=\\d)", "$1 "); p.number = who;
            place(how, p);
            return;
        }
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            tell("I may not see your contacts yet. Open Mark and allow Contacts and Phone.", "Contacts பாக்க permission இல்ல. Mark-ஐ open பண்ணி Contacts, Phone allow பண்ணுங்க.");
            return;
        }
        List<Person> found = people(who);
        if (found.isEmpty()) { tell("I found no contact called " + who + ".", who + "-ன்னு contact இல்ல."); return; }
        if (found.size() > 1) {
            StringBuilder names = new StringBuilder();
            for (int i = 0; i < Math.min(4, found.size()); i++) names.append(i > 0 ? ", " : "").append(found.get(i).name);
            tell("I found " + names + ". Say the full name.", names + " இருக்காங்க. முழு பேரை சொல்லுங்க.");
            return;
        }
        Person p = found.get(0);
        if (p.fit >= 85) { place(how, p); return; }
        question = () -> place(how, p); // not sure: a wrong call can not be taken back
        questionUntil = SystemClock.elapsedRealtime() + 25000;
        tell("Shall I call " + p.name + "? Say yes or no.", p.name + "-க்கு call பண்ணட்டுமா? ஆமா இல்ல வேண்டாம்னு சொல்லுங்க.");
    }

    private void place(String how, Person p) {
        TelephonyManager phone = getSystemService(TelephonyManager.class);
        boolean sim = getPackageManager().hasSystemFeature(PackageManager.FEATURE_TELEPHONY) && phone.getSimState() == TelephonyManager.SIM_STATE_READY;
        Intent i = null;
        boolean plain = how.equals("call");
        if (!plain || !sim) i = whatsapp(p, how.equals("video_call"));
        if (i == null && !plain) { tell("I found no WhatsApp for " + p.name + ".", p.name + "-க்கு WhatsApp இல்ல."); return; }
        if (i == null && !sim) { tell("This tablet has no SIM card, so I can not call " + p.name + ".", "இந்த tablet-ல SIM இல்ல, அதனால call பண்ண முடியாது."); return; }
        boolean direct = checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED && p.number.replaceAll("\\D", "").length() > 4; // short numbers: the person presses call
        if (i == null) i = new Intent(direct ? Intent.ACTION_CALL : Intent.ACTION_DIAL, Uri.fromParts("tel", p.number, null));
        Intent go = i;
        notBefore = SystemClock.elapsedRealtime() + 8000;
        tell("Calling " + p.name + (go.getPackage() != null ? " on WhatsApp" : ""), p.name + "-க்கு " + (go.getPackage() != null ? "WhatsApp-ல " : "") + "call பண்றேன்");
        main.postAtTime(() -> go(go, null, null), "call", SystemClock.uptimeMillis() + 2500); // he says the name first, so there is time to stop it
    }

    /** WhatsApp keeps its own call entries at each contact. */
    private Intent whatsapp(Person p, boolean video) {
        if (p.id < 0) return null;
        for (String app : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
            String type = "vnd.android.cursor.item/vnd." + app + (video ? ".video.call" : ".voip.call");
            try (Cursor c = getContentResolver().query(ContactsContract.Data.CONTENT_URI, new String[]{ContactsContract.Data._ID},
                    ContactsContract.Data.CONTACT_ID + "=? AND " + ContactsContract.Data.MIMETYPE + "=?", new String[]{String.valueOf(p.id), type}, null)) {
                if (c != null && c.moveToFirst()) return new Intent(Intent.ACTION_VIEW).setDataAndType(ContentUris.withAppendedId(ContactsContract.Data.CONTENT_URI, c.getLong(0)), type).setPackage(app);
            }
        }
        return null;
    }

    /** Finds the first video for the words and starts it. YouTube plays a video that is opened by its address. */
    private void play(String words) {
        thinking = true;
        heard = heard.isEmpty() ? words : heard;
        tell("Playing " + words, words + " போடுறேன்");
        work.execute(() -> {
            String video = null;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL("https://www.youtube.com/results?search_query=" + enc(words)).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(10000);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36");
                c.setRequestProperty("Accept-Language", "en-IN,en;q=0.9,ta;q=0.8");
                try (java.io.Reader in = new java.io.InputStreamReader(c.getInputStream(), "UTF-8")) { // stop at the first video: the page is large
                    StringBuilder page = new StringBuilder();
                    char[] some = new char[32768];
                    for (int n; video == null && (n = in.read(some)) > 0; ) {
                        int from = Math.max(0, page.length() - 100);
                        page.append(some, 0, n);
                        video = Commands.firstVideo(page.substring(from));
                    }
                }
            } catch (Exception e) { Log.w(TAG, "YouTube search: " + e); } finally { if (c != null) c.disconnect(); }
            String id = video;
            Log.i(TAG, "video " + id);
            main.post(() -> {
                thinking = false;
                if (id == null) { searchYoutube(words); return; }
                notBefore = SystemClock.elapsedRealtime() + 12000; // let the song begin before listening again
                go(youtube(web("https://www.youtube.com/watch?v=" + id)), null, null);
            });
        });
    }

    private void searchYoutube(String words) { go(youtube(web("https://www.youtube.com/results?search_query=" + enc(words))), "Here are the YouTube results for " + words, "YouTube-ல " + words + " தேடிட்டேன்"); }

    private Intent youtube(Intent i) {
        Intent app = new Intent(i).setPackage("com.google.android.youtube");
        return getPackageManager().resolveActivity(app, 0) != null ? app : i;
    }

    private Intent chrome(Intent i) {
        Intent app = new Intent(i).setPackage("com.android.chrome");
        return getPackageManager().resolveActivity(app, 0) != null ? app : i;
    }

    private static Intent web(String url) { return new Intent(Intent.ACTION_VIEW, Uri.parse(url)); }

    private static String enc(String s) { try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; } }

    /** Opens it, and says so. en is null when he has said it already. */
    private void go(Intent i, String en, String ta) {
        if (!onScreen && !Settings.canDrawOverlays(this)) { // Android would silently refuse
            tell("Open Mark and allow him to display over other apps. Then I can do this from everywhere.", "Mark-ஐ open பண்ணி, மத்த app மேல காட்ட allow பண்ணுங்க. அப்புறம் எங்க இருந்தும் பண்ணுவேன்.");
            return;
        }
        try {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            if (en != null) tell(en, ta);
        } catch (ActivityNotFoundException | SecurityException e) { Log.w(TAG, "not opened: " + e.getClass().getSimpleName()); tell("Android did not let me open that.", "அதை open பண்ண Android விடல."); }
    }

    private void media(int key) {
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, key));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, key));
    }

    private void volume(String to) {
        int most = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC), now = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
        int step = Math.max(1, most / 6);
        int level = to.matches("\\d+") ? Math.round(Math.min(100, Integer.parseInt(to)) * most / 100f) : to.equals("down") ? now - step : now + step;
        level = Math.max(0, Math.min(most, level));
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, level, AudioManager.FLAG_SHOW_UI);
        String percent = Math.round(level * 100f / most) + " percent";
        tell("Volume " + percent, "Volume " + percent);
    }

    private void clock(String kind, String target) {
        try {
            if (kind.equals("timer")) {
                go(new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, Math.round(Float.parseFloat(target) * 60)).putExtra(AlarmClock.EXTRA_SKIP_UI, true), "Timer set for " + target + " minutes", target + " நிமிஷத்துக்கு timer வெச்சுட்டேன்");
            } else {
                String[] t = target.split(":");
                go(new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, Integer.parseInt(t[0])).putExtra(AlarmClock.EXTRA_MINUTES, Integer.parseInt(t[1]))
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true), "Alarm set for " + target, target + "-க்கு alarm வெச்சுட்டேன்");
            }
        } catch (RuntimeException e) { tell("I did not catch the time. Please say it again.", "நேரம் புரியல. திரும்ப சொல்லுங்க."); }
    }

    // ---------- telling ----------
    private void note(String text) { reply = text; changed.run(); }

    private static boolean tamil(String s) { return s.codePoints().anyMatch(c -> c >= 0x0B80 && c <= 0x0BFF); }

    /** Every answer is shown and spoken: in Tamil if Tamil was chosen or spoken, else in English. */
    void tell(String en, String ta) {
        boolean inTamil = saved.getString("language", "en-IN").startsWith("ta") || tamil(heard);
        note(inTamil ? ta : en);
        speak(reply, en);
    }

    private void speak(String text, String english) {
        if (!voiceReady) { waiting = text; return; }
        boolean ta = tamil(text);
        if (ta && voice.setLanguage(new Locale("ta", "IN")) < 0) { // no Tamil voice on this device
            ta = false;
            text = tamil(english) ? "My answer is on the screen. This device has no Tamil voice yet." : english;
        }
        if (!ta && voice.setLanguage(new Locale("en", "IN")) < 0 && voice.setLanguage(Locale.US) < 0) voice.setLanguage(Locale.getDefault());
        speaking = true;
        if (listening) restart(0); // do not hear his own voice
        quiet(false);
        if (audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0 && !reply.startsWith("Volume")) { reply += "\n(The volume is 0. Turn it up to hear me.)"; changed.run(); }
        int ok = voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "say");
        remember("say: " + text + (ok == TextToSpeech.SUCCESS ? "" : " (failed)"));
        main.removeCallbacks(spokenAtLast);
        main.postDelayed(spokenAtLast, ok == TextToSpeech.SUCCESS ? 4000 + text.length() * 120L : 0);
    }
    private final Runnable spokenAtLast = this::spoken; // in case the voice never reports its end

    private void spoken() { main.removeCallbacks(spokenAtLast); speaking = false; notBefore = Math.max(notBefore, SystemClock.elapsedRealtime() + 400); main.postDelayed(this::goOn, 200); }

    private void show(State s) { if (state != s) { state = s; changed.run(); paintBubble(); } }

    // ---------- the small circle over other apps ----------
    private void showBubble(boolean on) {
        WindowManager wm = getSystemService(WindowManager.class);
        if (on == (bubble != null)) return;
        if (!on) { wm.removeView(bubble); bubble = null; return; }
        int size = Math.round(56 * getResources().getDisplayMetrics().density);
        WindowManager.LayoutParams at = new WindowManager.LayoutParams(size, size, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        at.gravity = Gravity.TOP | Gravity.START;
        at.x = saved.getInt("x", 0); at.y = saved.getInt("y", size * 4);
        View v = new View(this);
        v.setContentDescription("Mark. Touch to speak. Hold to open.");
        v.setOnClickListener(x -> listenNow());
        v.setOnLongClickListener(x -> { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; });
        float[] from = new float[4];
        v.setOnTouchListener((x, e) -> {
            if (e.getAction() == MotionEvent.ACTION_DOWN) { from[0] = e.getRawX(); from[1] = e.getRawY(); from[2] = at.x; from[3] = at.y; }
            boolean far = Math.hypot(e.getRawX() - from[0], e.getRawY() - from[1]) > size / 4f;
            if (e.getAction() == MotionEvent.ACTION_MOVE && far) {
                at.x = Math.round(from[2] + e.getRawX() - from[0]); at.y = Math.round(from[3] + e.getRawY() - from[1]);
                wm.updateViewLayout(v, at);
                v.cancelLongPress(); v.setPressed(false);
            }
            if (e.getAction() == MotionEvent.ACTION_UP && far) { saved.edit().putInt("x", at.x).putInt("y", at.y).apply(); return true; }
            return false;
        });
        bubble = v;
        paintBubble();
        wm.addView(v, at);
    }

    private void paintBubble() {
        if (bubble == null) return;
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{state.colour, 0xFF0B0D12});
        d.setShape(GradientDrawable.OVAL);
        d.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        d.setGradientRadius(26 * getResources().getDisplayMetrics().density);
        d.setStroke(Math.round(3 * getResources().getDisplayMetrics().density), state.colour);
        bubble.setBackground(d);
    }
}
