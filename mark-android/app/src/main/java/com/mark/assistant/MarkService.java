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
import android.net.Uri;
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
        SPEAKING(0xFFFFB14A, "Speaking"), MUSIC(0xFF6D768C, "Waiting while sound plays");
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
    private View bubble;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        current = this;
        saved = getSharedPreferences("mark", MODE_PRIVATE);
        audio = getSystemService(AudioManager.class);
        voice = new TextToSpeech(this, status -> voiceReady = status == TextToSpeech.SUCCESS);
        voice.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { main.post(() -> spoken()); }
            @Override public void onError(String id) { main.post(() -> spoken()); }
        });
        main.post(this::tick);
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
        boolean sound = soundTicks >= 2 && !asked;
        if (listening && (sound || now - startedAt > 20000)) restart(sound ? 0 : 300);
        boolean screenOn = getSystemService(PowerManager.class).isInteractive();
        if (!listening && !thinking && !speaking && screenOn && !sound && now >= notBefore) listen();
        if (sound || !screenOn) quiet(false);
        show(thinking ? State.THINKING : speaking ? State.SPEAKING : sound ? State.MUSIC : listening && state == State.HEARING ? State.HEARING : State.LISTENING);
        showBubble(!onScreen && Settings.canDrawOverlays(this));
    }

    private void listen() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            notBefore = Long.MAX_VALUE;
            tell("This device has no speech recognition. Install or turn on the Google app.");
            return;
        }
        if (ears == null) { ears = SpeechRecognizer.createSpeechRecognizer(this); ears.setRecognitionListener(this); }
        String language = saved.getString("language", "en-IN");
        listening = true;
        startedAt = SystemClock.elapsedRealtime();
        quiet(true);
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
        if (audio.isMusicActive()) media(KeyEvent.KEYCODE_MEDIA_PAUSE);
        asked = true;
        soundTicks = 0;
        if (!listening) notBefore = SystemClock.elapsedRealtime() + 300;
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
        if (words != null && !words.isEmpty()) hear(words, wasAsked);
    }
    @Override public void onError(int error) {
        Log.i(TAG, "recogniser: " + error);
        asked = false;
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
        boolean called = Commands.isCalled(best) || wasAsked, attentive = called || onScreen;
        for (String said : guesses) {
            if (!attentive && said.trim().split("\\s+").length > 7) continue; // talk or a TV in the room, not a command
            Commands.Act act = Commands.parse(said);
            if (act == null || act.name.equals("maybe") && !(attentive && find(act.target, 100) != null)) continue;
            if (act.name.equals("open") && find(act.target, 60) == null && site(act.target) == null) continue;
            heard = said;
            changed.run();
            run(act.name.equals("maybe") ? "open" : act.name, act.target, "");
            return;
        }
        heard = best;
        reply = "";
        changed.run();
        // Other talk in the room is not sent anywhere, unless Mark was called or his screen is open
        if (attentive && !Commands.withoutName(best).isEmpty()) ask(best);
    }

    private void ask(String said) {
        String key = saved.getString("key", "");
        if (key.isEmpty()) { tell("I do not know this command. For questions, add your Gemini key in Settings."); return; }
        thinking = true;
        show(State.THINKING);
        Deque<String[]> before = new ArrayDeque<>(history);
        work.execute(() -> {
            Gemini.Answer a = new Gemini.Answer();
            try { a = Gemini.ask(key, said, before); } catch (Exception e) {
                Log.w(TAG, "Gemini: " + e.getClass().getSimpleName());
                a.reply = e instanceof IllegalStateException ? e.getMessage() : "Gemini gave no usable answer. Please try again.";
            }
            Gemini.Answer out = a;
            main.post(() -> {
                thinking = false;
                if (!out.reply.isEmpty()) { history.add(new String[]{said, out.reply}); if (history.size() > 8) history.remove(); }
                if (out.action.equals("none")) { if (!out.reply.isEmpty()) tell(out.reply); } else run(out.action, out.target, out.reply);
            });
        });
    }

    // ---------- doing ----------
    void run(String name, String target, String say) {
        Log.i(TAG, "do " + name + ": " + target);
        quiet(false);
        switch (name) {
            case "open": open(target); break;
            case "play": play(target); break;
            case "search_google": go(web("https://www.google.com/search?q=" + enc(target)), "Searching Google for " + target); break;
            case "search_youtube": searchYoutube(target); break;
            case "website":
                String site = target.replaceFirst("^https?://", "");
                if (site.matches("(?i)([a-z0-9-]+\\.)+[a-z]{2,}(/\\S*)?")) go(web("https://" + site), "Opening " + site); else tell("I do not know this website.");
                break;
            case "volume": volume(target); break;
            case "media":
                media(target.equals("next") ? KeyEvent.KEYCODE_MEDIA_NEXT : target.equals("previous") ? KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    : target.equals("play") ? KeyEvent.KEYCODE_MEDIA_PLAY : KeyEvent.KEYCODE_MEDIA_PAUSE);
                notBefore = SystemClock.elapsedRealtime() + (target.equals("pause") ? 300 : 4000);
                note(target.equals("pause") ? "Paused" : "Done"); break;
            case "home":
                if (audio.isMusicActive() && target.equals("close")) media(KeyEvent.KEYCODE_MEDIA_PAUSE);
                go(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), "Went to the home screen"); break;
            case "time": tell("It is " + DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()) + "."); break;
            case "alarm": case "timer": clock(name, target); break;
            case "stop_listening": stopSelf(); break;
            default: tell(say.isEmpty() ? "I can not do that yet." : say);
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

    private void open(String target) {
        ResolveInfo app = find(target, 60);
        if (app != null) {
            go(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(app.activityInfo.packageName, app.activityInfo.name)
                .addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED), "Opened " + app.loadLabel(getPackageManager()));
        } else if (site(target) != null) go(web("https://" + site(target)), target + " is not installed, so I opened its website");
        else tell("I found no app called " + target + ".");
    }

    /** Finds the first video for the words and starts it. YouTube plays a video that is opened by its address. */
    private void play(String words) {
        thinking = true;
        heard = heard.isEmpty() ? words : heard;
        note("Finding " + words);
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
                go(youtube(web("https://www.youtube.com/watch?v=" + id)), "Playing " + words);
            });
        });
    }

    private void searchYoutube(String words) { go(youtube(web("https://www.youtube.com/results?search_query=" + enc(words))), "Here are the YouTube results for " + words); }

    private Intent youtube(Intent i) {
        Intent app = new Intent(i).setPackage("com.google.android.youtube");
        return getPackageManager().resolveActivity(app, 0) != null ? app : i;
    }

    private static Intent web(String url) { return new Intent(Intent.ACTION_VIEW, Uri.parse(url)); }

    private static String enc(String s) { try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; } }

    private void go(Intent i, String did) {
        if (!onScreen && !Settings.canDrawOverlays(this)) { // Android would silently refuse
            tell("Open Mark and allow him to display over other apps. Then I can do this from everywhere.");
            return;
        }
        try {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            note(did);
        } catch (ActivityNotFoundException | SecurityException e) { tell("Android did not let me open that."); }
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
        note("Volume " + Math.round(level * 100f / most) + " percent");
    }

    private void clock(String kind, String target) {
        try {
            if (kind.equals("timer")) {
                go(new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, Math.round(Float.parseFloat(target) * 60)).putExtra(AlarmClock.EXTRA_SKIP_UI, true), "Timer for " + target + " minutes");
            } else {
                String[] t = target.split(":");
                go(new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, Integer.parseInt(t[0])).putExtra(AlarmClock.EXTRA_MINUTES, Integer.parseInt(t[1]))
                    .putExtra(AlarmClock.EXTRA_SKIP_UI, true), "Alarm for " + target);
            }
        } catch (RuntimeException e) { tell("I did not catch the time. Please say it again."); }
    }

    // ---------- telling ----------
    private void note(String text) { reply = text; changed.run(); }

    void tell(String text) {
        note(text);
        quiet(false);
        if (!voiceReady) return;
        boolean tamil = text.codePoints().anyMatch(c -> c >= 0x0B80 && c <= 0x0BFF);
        int ok = voice.setLanguage(tamil ? new Locale("ta", "IN") : new Locale("en", "IN"));
        if (ok < 0) { reply = text + (tamil ? "\n(This device has no Tamil voice yet. Add it in Android's text-to-speech settings.)" : ""); changed.run(); return; }
        speaking = true;
        if (listening) restart(0); // do not hear his own voice
        voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "say");
        main.removeCallbacks(spokenAtLast);
        main.postDelayed(spokenAtLast, 4000 + text.length() * 120L);
    }
    private final Runnable spokenAtLast = this::spoken; // in case the voice never reports its end

    private void spoken() { speaking = false; notBefore = SystemClock.elapsedRealtime() + 400; }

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
