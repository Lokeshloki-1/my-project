package com.mark.assistant;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class CommandsTest {
    private static void is(String said, String act) { assertEquals(said, act, String.valueOf(Commands.parse(said))); }

    @Test public void opensApps() {
        for (String s : new String[]{"YouTube open pannu", "Mark, YouTube open pannu.", "hey mark open YouTube", "you tube open Punnu", "open the YouTube app",
            "மார்க் யூடியூப் ஓபன் பண்ணு", "யூடியூப் திற", "YouTube ah open panunga"}) is(s, "open:youtube");
        is("open play store", "open:play store");
        is("Google Maps open", "open:google maps");
        is("Instagram", "maybe:instagram");
    }

    @Test public void playsSongs() {
        for (String s : new String[]{"play songs", "YouTube la poita play songs", "youtube la poi paly songs", "Mark songs podu", "பாட்டு போடு", "open YouTube and play songs", "play some music"})
            is(s, "play:" + Commands.ANY_SONGS);
        is("play Ilaiyaraaja songs", "play:ilaiyaraaja songs");
        is("YouTube open pannu Anirudh songs play pannu", "play:anirudh songs");
        is("Mark, Hukum song podu", "play:hukum song");
    }

    @Test public void controls() {
        is("stop the song", "media:pause"); is("pause", "media:pause"); is("next song", "media:next"); is("play", "media:play");
        is("volume 40", "volume:40"); is("volume 40 podu", "volume:40"); is("volume kammi pannu", "volume:down"); is("sound increase", "volume:up"); is("mute", "volume:0");
        is("what is the time", "time:"); is("go home", "home:"); is("YouTube close pannu", "home:close"); is("stop listening", "stop_listening:");
        is("search market graph", "search_google:market graph"); is("YouTube la cooking videos search pannu", "search_youtube:cooking videos");
    }

    @Test public void calls() {
        for (String s : new String[]{"call amma", "amma ku call pannu", "Mark, amma ku phone pannu", "make a call to amma", "amma call podu"}) is(s, "call:amma");
        is("அம்மாவுக்கு கால் பண்ணு", "call:அம்மாவுக்கு"); is("ammavukku call pannu", "call:ammavukku");
        is("call 98765 43210", "call:9876543210"); is("Ravi Kumar ku WhatsApp la call pannu", "whatsapp_call:ravi kumar"); is("Priya ku video call pannu", "video_call:priya");
        is("phone open pannu", "open:phone"); is("open Call of Duty", "open:call of duty");
        assertEquals(100, Commands.fitsPerson("ammavukku", "Amma")); assertEquals(100, Commands.fitsPerson("Ravikku", "Ravi")); assertEquals(100, Commands.fitsPerson("kumaruku", "Kumar"));
        assertEquals(90, Commands.fitsPerson("ravi", "Ravi Kumar")); assertEquals(100, Commands.fitsPerson("amma", "Ammaa"));
        assertTrue(Commands.fitsPerson("amma", "Appa") == 0 && Commands.fitsPerson("ravi", "Rani") == 0 && Commands.fitsPerson("suresh", "Ramesh") == 0);
        assertTrue(Commands.isYes("aama") && Commands.isYes("ஆமா") && Commands.isNo("venam") && !Commands.isYes("open youtube"));
    }

    @Test public void insideYoutube() {
        for (String s : new String[]{"hey mark", "love you hey mark", "mark", "a mark", "hey mark the song"}) assertEquals(s, "", Commands.calledIn(s));
        assertEquals("next", Commands.calledIn("mark next song")); assertEquals("next", Commands.calledIn("hey mark next song")); assertEquals("volume up", Commands.calledIn("a mark volume up"));
        for (String s : new String[]{"", "market", "on your mark my love", "hey", "please mark the date"}) assertNull(s, Commands.calledIn(s));
        assertEquals("anirudh", Commands.titleIn("Mark Anirudh podu", true)); assertEquals("leo trailer", Commands.titleIn("Leo trailer", false));
        assertNull(Commands.titleIn("I am going home", false)); assertNull(Commands.titleIn("who is Anirudh", true));
        assertTrue(Commands.needsTouch("scroll pannu") && !Commands.needsTouch("next song"));
    }

    @Test public void noticesSpeechOverAVideo() {
        java.util.Random r = new java.util.Random(1);
        Jump jump = new Jump();
        int early = 0, late = 0;
        for (int f = 0; f < 200; f++) { // music that swells and falls; from 15 seconds on somebody speaks over it for one second
            short[] s = new short[Jump.FRAME];
            boolean speaks = f >= 150 && f < 160;
            for (int i = 0; i < s.length; i++) s[i] = (short) (r.nextGaussian() * (800 + 500 * Math.sin(f * .7)) + (speaks ? r.nextGaussian() * 3500 : 0));
            if (jump.hears(s, 0, s.length)) { if (speaks) late++; else early++; }
        }
        assertEquals(0, early);
        assertTrue(late > 0);
    }

    @Test public void searches() {
        for (String s : new String[]{"search market graph", "market graph search pannu", "Chrome la market graph search pannu", "Chrome open panni market graph search pannu", "open Chrome and search market graph",
            "search market graph in Chrome", "Mark, Google la market graph search pannu", "search for market graph", "search pannu market graph", "Chrome la poi market graph nu search pannu", "market graph search banu",
            "market graph search pani kudu", "market graph pathi search pannu", "market graph thedu", "can you search market graph please", "market graph search panni kaatu", "Chrome la market graph paaru",
            "I want to search market graph", "Chrome la search pannu market graph"}) is(s, "search_google:market graph");
        is("குரோம்ல தங்கம் விலை சர்ச் பண்ணு", "search_google:தங்கம் விலை"); is("கூகுள்ல தங்கம் விலை தேடு", "search_google:தங்கம் விலை");
        is("search how to play chess", "search_google:how to play chess"); is("search flights to Delhi", "search_google:flights to delhi");
        is("YouTube la cooking videos search pannu", "search_youtube:cooking videos"); is("Chrome open pannu", "open:chrome"); is("open Google Maps", "open:google maps");
        assertNull(Commands.parse("the police search goes on in the city"));
        assertTrue(Commands.isQuestion("who is Ajith Kumar") && Commands.isQuestion("gold rate today") && !Commands.isQuestion("I am going home"));
    }

    @Test public void smallTalk() {
        is("hello", "chat:hello"); is("Hi Mark how are you", "chat:hello"); is("who are you", "chat:name"); is("thank you", "chat:thanks");
        is("battery evlo iruku", "battery:"); is("what is the date today", "date:"); is("wifi open pannu", "open:wifi"); is("கேலரி ஓபன் பண்ணு", "open:gallery");
    }

    @Test public void talkIsNotACommand() {
        for (String s : new String[]{"what is open source software and why do people use it", "how are you doing today my friend", "", "Mark"}) assertNull(s, Commands.parse(s));
        assertTrue(Commands.isCalled("Hey Mark open it") && !Commands.isCalled("market graph"));
    }

    @Test public void appNames() {
        assertEquals(100, Commands.fits("youtube", "YouTube"));
        assertTrue(Commands.fits("youtube", "YouTube") > Commands.fits("youtube", "YouTube Music"));
        assertTrue(Commands.fits("chrome", "Google Chrome") > 0 && Commands.fits("teligram", "Telegram") > 0);
        assertEquals(0, Commands.fits("youtube", "Instagram"));
    }

    @Test public void findsTheFirstVideo() {
        assertEquals("abcDEF12_-3", Commands.firstVideo("x{\"adSlot\":1},{\"videoRenderer\":{\"videoId\":\"abcDEF12_-3\",\"thumb"));
        assertNull(Commands.firstVideo("<html>no</html>"));
    }
}
