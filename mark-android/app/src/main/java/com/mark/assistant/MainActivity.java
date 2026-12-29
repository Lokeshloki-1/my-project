package com.mark.assistant;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Mark's own screen. Opening it turns the microphone on. */
public final class MainActivity extends Activity {
    private static final int TEXT = 0xFFECEFF6, DIM = 0xFF9AA3B8, ICE = 0xFF7FD4FF;
    private SharedPreferences saved;
    private TextView state, heard, reply, earNote;
    private Button microphone, language, everywhere, brain, ear, awake, test;
    private boolean asked;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        saved = getSharedPreferences("mark", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        LinearLayout page = column(), bar = new LinearLayout(this), controls = new LinearLayout(this);
        page.setPadding(dp(24), dp(16), dp(24), dp(24));
        page.setFitsSystemWindows(true);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        TextView name = text(22, TEXT);
        name.setText("Mark");
        name.setGravity(Gravity.START);
        bar.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(button("Settings", v -> settings()));
        page.addView(bar, new LinearLayout.LayoutParams(-1, -2));

        CoreView core = new CoreView(this);
        core.setContentDescription("Touch to speak");
        core.setOnClickListener(v -> { if (MarkService.current == null) start(); else MarkService.current.listenNow(); });
        page.addView(core, new LinearLayout.LayoutParams(-1, 0, 1));
        page.addView(state = text(26, ICE));
        page.addView(heard = text(17, DIM));
        page.addView(reply = text(20, TEXT));
        reply.setMinLines(2);

        everywhere = button("Let Mark open apps from everywhere", v -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))));
        page.addView(everywhere);
        page.addView(brain = button("Add Gemini key, so Mark can answer questions", v -> settings()));
        page.addView(test = button("Test Gemini", v -> { if (MarkService.current != null) MarkService.current.testGemini(); }));
        page.addView(awake = button("Do not let Android stop Mark", v -> startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())))));
        page.addView(ear = button("Get \"Hey Mark\" for YouTube (" + Ear.MEGABYTES + " MB, once)", v -> { if (MarkService.current != null) MarkService.current.fetchEar(); }));
        page.addView(earNote = text(14, DIM));
        controls.setGravity(Gravity.CENTER);
        controls.addView(language = button("", v -> {
            boolean tamil = "ta-IN".equals(saved.getString("language", "en-IN"));
            saved.edit().putString("language", tamil ? "en-IN" : "ta-IN").apply();
            draw();
        }));
        controls.addView(microphone = button("", v -> { if (MarkService.current == null) start(); else stopService(new Intent(this, MarkService.class)); }));
        page.addView(controls, new LinearLayout.LayoutParams(-1, -2));
        setContentView(page);
        draw();
    }

    @Override protected void onResume() {
        super.onResume();
        if (MarkService.current != null) here(true); else if (!asked || allowed()) start();
        if (allowed() && !asked) ask(); // new in this version: phone and contacts
        draw();
    }

    @Override protected void onPause() { super.onPause(); here(false); }

    private void here(boolean yes) {
        MarkService mark = MarkService.current;
        if (mark == null) return;
        mark.onScreen = yes;
        mark.changed = yes ? this::draw : () -> { };
    }

    private boolean allowed() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }

    private void ask() {
        asked = true;
        java.util.List<String> need = new java.util.ArrayList<>();
        for (String p : new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.CALL_PHONE, Manifest.permission.READ_CONTACTS, "android.permission.POST_NOTIFICATIONS"})
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED && (Build.VERSION.SDK_INT >= 33 || !p.endsWith("POST_NOTIFICATIONS"))) need.add(p);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 1);
    }

    private void start() {
        if (!allowed()) { ask(); return; }
        startForegroundService(new Intent(this, MarkService.class));
        getWindow().getDecorView().postDelayed(() -> { here(hasWindowFocus() || !isFinishing() && getWindow().getDecorView().isShown()); draw(); }, 200);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (allowed()) { if (MarkService.current == null) start(); } else { state.setText("Microphone not allowed"); reply.setText("Mark needs the microphone to hear you. Touch \"Turn microphone on\" to allow it."); }
    }

    private void draw() {
        MarkService mark = MarkService.current;
        MarkService.State s = mark == null ? MarkService.State.OFF : mark.state;
        state.setText(s == MarkService.State.MUSIC && (Ear.isReady() || saved.getBoolean("pauseForSpeech", true)) ? "Sound is on. Just speak." : s.label);
        String note = mark == null ? "" : mark.earNote;
        earNote.setText(note);
        earNote.setVisibility(note.isEmpty() ? View.GONE : View.VISIBLE);
        ear.setVisibility(mark == null || Ear.isReady() || note.contains("%") ? View.GONE : View.VISIBLE);
        state.setTextColor(s.colour);
        heard.setText(mark == null || mark.heard.isEmpty() ? "Say: YouTube open pannu, or: play songs" : mark.heard);
        reply.setText(mark == null ? "" : mark.reply);
        microphone.setText(mark == null ? "Turn microphone on" : "Turn microphone off");
        language.setText("ta-IN".equals(saved.getString("language", "en-IN")) ? "I speak: தமிழ்" : "I speak: English");
        awake.setVisibility(getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()) ? View.GONE : View.VISIBLE);
        test.setVisibility(mark == null || saved.getString("key", "").isEmpty() ? View.GONE : View.VISIBLE);
        brain.setVisibility(saved.getString("key", "").isEmpty() ? View.VISIBLE : View.GONE);
        everywhere.setVisibility(Settings.canDrawOverlays(this) ? View.GONE : View.VISIBLE);
    }

    private void settings() {
        EditText key = new EditText(this);
        key.setHint("Gemini API key");
        key.setSingleLine();
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setText(saved.getString("key", ""));
        LinearLayout box = column();
        box.setPadding(dp(24), dp(8), dp(24), 0);
        box.addView(key, new LinearLayout.LayoutParams(-1, -2));
        CheckBox speech = new CheckBox(this), name = new CheckBox(this);
        speech.setText("Pause a video when I speak");
        speech.setChecked(saved.getBoolean("pauseForSpeech", true));
        name.setText("Answer only when I say \"Mark\" (for a room with other people or a TV)");
        name.setChecked(saved.getBoolean("nameOnly", false));
        box.addView(speech); box.addView(name);
        new AlertDialog.Builder(this).setTitle("Settings")
            .setMessage("Opening apps, calls and songs work without a key. For questions, paste your Gemini key. The key stays on this device and is sent only to Google Gemini. Everything Mark hears and does not know as a command is then sent to Gemini to be answered, unless you choose \"only when I say Mark\".")
            .setView(box).setNegativeButton("Cancel", null)
            .setNeutralButton("What Mark heard", (d, w) -> new AlertDialog.Builder(this).setTitle("What Mark heard")
                .setMessage(MarkService.current == null ? "The microphone is off." : MarkService.current.report()).setPositiveButton("Close", null).show())
            .setPositiveButton("Save", (d, w) -> saved.edit().putString("key", key.getText().toString().trim())
                .putBoolean("pauseForSpeech", speech.isChecked()).putBoolean("nameOnly", name.isChecked()).apply()).setOnDismissListener(d -> draw()).show();
    }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        return l;
    }
    private TextView text(int size, int colour) {
        TextView t = new TextView(this);
        t.setTextSize(size); t.setTextColor(colour); t.setGravity(Gravity.CENTER); t.setPadding(0, dp(4), 0, dp(4));
        return t;
    }
    private Button button(String label, View.OnClickListener then) {
        Button b = new Button(this);
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(9)); d.setStroke(dp(1), 0xFF3A4153); d.setColor(0xFF12151D);
        b.setBackground(d);
        b.setText(label); b.setAllCaps(false); b.setTextColor(TEXT); b.setTextSize(16); b.setMinHeight(dp(48)); b.setPadding(dp(18), 0, dp(18), 0);
        LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(-2, -2);
        at.setMargins(dp(6), dp(6), dp(6), dp(6));
        b.setLayoutParams(at);
        b.setOnClickListener(then);
        return b;
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
}
