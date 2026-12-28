package com.mark.assistant;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.view.View;

/** Mark's round core. Its wave is the real loudness of the microphone while he listens. */
final class CoreView extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path wave = new Path();
    private float level, turn;
    private long before;

    CoreView(Context c) { super(c); }

    @Override protected void onDraw(Canvas c) {
        long now = System.nanoTime();
        float step = Math.min((now - before) / 1e9f, .05f), t = (now / 1000000 % 10000000) / 1000f;
        before = now;
        MarkService mark = MarkService.current;
        MarkService.State state = mark == null ? MarkService.State.OFF : mark.state;
        float target = state == MarkService.State.SPEAKING ? .4f + .3f * (float) Math.sin(t * 7) : mark == null ? 0 : mark.loudness;
        level += (target - level) * .2f;
        turn += step * (state == MarkService.State.THINKING ? 140 : state == MarkService.State.OFF ? 6 : 20);
        int colour = state.colour;
        float R = Math.min(getWidth(), getHeight()) * .36f;
        c.translate(getWidth() / 2f, getHeight() / 2f);

        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new RadialGradient(0, 0, R * (.62f + level * .3f), new int[]{colour, colour & 0x70FFFFFF, colour & 0xFFFFFF}, new float[]{0, .25f, 1}, Shader.TileMode.CLAMP));
        c.drawCircle(0, 0, R, paint);
        paint.setShader(null);
        paint.setStyle(Paint.Style.STROKE);
        paint.setColor(colour);
        for (int k = 0; k < 2; k++) {
            wave.reset();
            for (int i = 0; i <= 180; i++) {
                double a = i / 180.0 * Math.PI * 2;
                float r = R * (.66f + (k == 0 ? 1 : -.7f) * level * .16f * (float) (Math.sin(a * 9 + t * 5) + Math.sin(a * 14 - t * 7)) / 1.5f);
                float x = (float) Math.cos(a) * r, y = (float) Math.sin(a) * r;
                if (i == 0) wave.moveTo(x, y); else wave.lineTo(x, y);
            }
            paint.setAlpha(k == 0 ? 240 : 100); paint.setStrokeWidth(R * .012f);
            c.drawPath(wave, paint);
        }
        paint.setAlpha(230); paint.setStrokeWidth(R * .035f);
        for (int i = 0; i < 3; i++) c.drawArc(-R, -R, R, R, turn + i * 120, 86, false, paint);
        paint.setAlpha(110); paint.setStrokeWidth(R * .01f);
        for (int i = 0; i < 72; i++) {
            double a = i / 72.0 * Math.PI * 2 + turn * .005;
            float far = R * (i % 6 == 0 ? 1.3f : 1.24f), x = (float) Math.cos(a), y = (float) Math.sin(a);
            c.drawLine(x * R * 1.2f, y * R * 1.2f, x * far, y * far, paint);
        }
        postInvalidateOnAnimation();
    }
}
