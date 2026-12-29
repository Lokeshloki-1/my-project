package com.mark.assistant;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.After;
import org.junit.Test;

import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.BiFunction;

/** Runs the real request code against a small stand-in for Google's server. */
public class GeminiTest {
    private static final String GOOD = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"action\\\":\\\"none\\\",\\\"target\\\":\\\"\\\",\\\"reply\\\":\\\"Five.\\\"}\"}]}}]}";
    private final List<String> asked = Collections.synchronizedList(new ArrayList<>());
    private ServerSocket server;

    private static String error(String message) { return "{\"error\":{\"message\":\"" + message + "\"}}"; }

    /** answer: gets the path and the body, returns "status text". */
    private void serve(BiFunction<String, String, String> answer) throws Exception {
        server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        Gemini.base = "http://127.0.0.1:" + server.getLocalPort() + "/";
        Thread t = new Thread(() -> {
            while (true) try (Socket s = server.accept()) {
                StringBuilder head = new StringBuilder();
                while (head.indexOf("\r\n\r\n") < 0) { int c = s.getInputStream().read(); if (c < 0) break; head.append((char) c); }
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?i)content-length: (\\d+)").matcher(head);
                byte[] body = new byte[m.find() ? Integer.parseInt(m.group(1)) : 0];
                for (int at = 0; at < body.length; ) at += s.getInputStream().read(body, at, body.length - at);
                String path = head.toString().split(" ")[1];
                asked.add(path);
                String[] out = answer.apply(path, new String(body, StandardCharsets.UTF_8)).split(" ", 2);
                byte[] text = out[1].getBytes(StandardCharsets.UTF_8);
                s.getOutputStream().write(("HTTP/1.1 " + out[0] + " X\r\nContent-Length: " + text.length + "\r\nConnection: close\r\n\r\n").getBytes());
                s.getOutputStream().write(text);
                s.getOutputStream().flush();
            } catch (java.io.IOException e) { if (server.isClosed()) return; }
        });
        t.setDaemon(true);
        t.start();
    }

    @After public void stop() throws Exception { server.close(); }

    private String ask() throws Exception { return Gemini.ask("test-key", "two plus three", new ArrayDeque<>()).reply; }

    @Test public void findsAModelThatWorks() throws Exception {
        serve((path, body) -> path.startsWith("/models?") ? "200 {\"models\":[{\"name\":\"models/gemini-9.1-flash\"},{\"name\":\"models/gemini-9.1-pro\"}]}"
            : path.contains("gemini-9.1-flash:") ? "200 " + GOOD : "404 " + error("model not found"));
        assertEquals("Five.", ask());
        assertTrue(Gemini.trail, Gemini.trail.contains("404 model not found") && Gemini.trail.endsWith("gemini-9.1-flash: 200; "));
        asked.clear();
        assertEquals("Five.", ask()); // and remembers it
        assertEquals(1, asked.size());
    }

    @Test public void triesWithoutTheThinkingSetting() throws Exception {
        serve((path, body) -> body.contains("thinkingLevel") ? "400 " + error("Unknown thinking level") : "200 " + GOOD);
        assertEquals("Five.", ask());
        assertEquals(2, asked.size());
    }

    @Test public void saysWhatIsWrong() throws Exception {
        serve((path, body) -> "400 " + error("API key not valid. Please pass a valid API key."));
        try { ask(); fail(); } catch (IllegalStateException e) { assertTrue(e.getMessage().contains("did not accept the key")); }
        assertEquals(1, asked.size());
        assertTrue(!Gemini.trail.contains("test-key"));
        stop();
        serve((path, body) -> path.startsWith("/models?") ? "200 {\"models\":[]}" : "429 " + error("quota"));
        try { ask(); fail(); } catch (IllegalStateException e) { assertTrue(e.getMessage().contains("quota")); }
    }
}
