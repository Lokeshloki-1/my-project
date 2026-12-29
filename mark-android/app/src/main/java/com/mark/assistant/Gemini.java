package com.mark.assistant;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Deque;
import java.util.Scanner;

/** Answers questions and understands unusual commands, with the owner's own Gemini key. */
final class Gemini {
    private static final String[] MODELS = {"gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"};
    private static final String SCHEMA = "{\"type\":\"OBJECT\",\"required\":[\"action\",\"target\",\"reply\"],\"properties\":{"
        + "\"action\":{\"type\":\"STRING\",\"enum\":[\"none\",\"open\",\"play\",\"search_google\",\"search_youtube\",\"website\",\"volume\",\"media\",\"alarm\",\"timer\",\"home\",\"call\",\"whatsapp_call\",\"video_call\"]},"
        + "\"target\":{\"type\":\"STRING\"},\"reply\":{\"type\":\"STRING\"}}}";

    static final class Answer { String action = "none", target = "", reply = ""; }

    /** Call from a background thread. An exception's message is for the person. */
    static Answer ask(String key, String said, Deque<String[]> history) throws Exception {
        JSONArray contents = new JSONArray();
        for (String[] turn : history) contents.put(part("user", turn[0])).put(part("model", turn[1]));
        contents.put(part("user", said));
        String rules = "You are Mark, a personal voice assistant on the user's Android tablet. It is " + new Date() + ".\n"
            + "The text is what speech recognition heard, so correct small mistakes. The user speaks English, Tamil or both mixed. Answer in the language they used, Tamil in Tamil script.\n"
            + "action is what they ask you to do on the tablet now, else none. target: open: the app's usual English name. play: words to find the song or video on YouTube. "
            + "search_google, search_youtube: the search words. website: the address. volume: 0 to 100, up or down. media: play, pause, next or previous. "
            + "call, whatsapp_call, video_call: only when they clearly ask to call now; the person's name in English letters as they said it, or the number. alarm: HH:MM in 24 hours. timer: minutes. home and none: empty.\n"
            + "reply is read aloud: one to three plain, friendly sentences, no markdown. With an action, only a few words saying that you are doing it. "
            + "If they want something else done on the tablet, say that you can not do it. Never claim that you did it, and never invent facts. "
            + "The microphone is always open, so a television or other people may be heard too. If the words are clearly not meant for you, leave reply empty with action none.";
        JSONObject body = new JSONObject().put("systemInstruction", new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", rules))))
            .put("contents", contents).put("generationConfig", new JSONObject().put("maxOutputTokens", 2048)
                .put("thinkingConfig", new JSONObject().put("thinkingLevel", "low"))
                .put("responseMimeType", "application/json").put("responseSchema", new JSONObject(SCHEMA)));
        String problem = "Gemini did not answer. Please try again.";
        for (String model : MODELS) {
            HttpURLConnection c = (HttpURLConnection) new URL("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent").openConnection();
            try {
                c.setConnectTimeout(8000); c.setReadTimeout(25000); c.setDoOutput(true);
                c.setRequestProperty("content-type", "application/json");
                c.setRequestProperty("x-goog-api-key", key);
                c.getOutputStream().write(body.toString().getBytes(StandardCharsets.UTF_8));
                int status = c.getResponseCode();
                String text = read(status < 400 ? c.getInputStream() : c.getErrorStream());
                if (status == 200) return answer(text);
                if (status == 401 || status == 403 || text.toLowerCase().contains("api key")) throw new IllegalStateException("Gemini did not accept the key. Please check it in Settings.");
                if (status == 429) problem = "Your Gemini quota is used up for now.";
            } catch (java.io.IOException e) {
                problem = "I can not reach Gemini. Please check the internet.";
            } finally { c.disconnect(); }
        }
        throw new IllegalStateException(problem);
    }

    private static Answer answer(String text) throws Exception {
        JSONArray parts = new JSONObject(text).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
        StringBuilder all = new StringBuilder();
        for (int i = 0; i < parts.length(); i++) if (!parts.getJSONObject(i).optBoolean("thought")) all.append(parts.getJSONObject(i).optString("text"));
        JSONObject o = new JSONObject(all.toString());
        Answer a = new Answer();
        a.action = o.optString("action", "none"); a.target = o.optString("target").trim(); a.reply = o.optString("reply").trim();
        return a;
    }

    private static JSONObject part(String role, String text) throws Exception {
        return new JSONObject().put("role", role).put("parts", new JSONArray().put(new JSONObject().put("text", text)));
    }

    static String read(InputStream in) {
        if (in == null) return "";
        try (Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) { return s.hasNext() ? s.next() : ""; }
    }
}
