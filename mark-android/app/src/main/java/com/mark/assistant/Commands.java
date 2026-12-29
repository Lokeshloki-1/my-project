package com.mark.assistant;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Understands the common commands at once, without the internet: English, Tamil, and Tamil in English letters. */
final class Commands {
    static final String ANY_SONGS = "latest tamil hit songs";

    /** One thing to do. */
    static final class Act {
        final String name, target;
        Act(String name, String target) { this.name = name; this.target = target; }
        @Override public String toString() { return name + ":" + target; }
    }

    private static final Map<String, String> ENGLISH = new HashMap<>();
    static {
        String[] pairs = {"யூடியூப்", "youtube", "யூட்யூப்", "youtube", "யூடியூப்ல", "youtube", "யூடியூபில்", "youtube", "யூடியூப்பில்", "youtube", "கூகுள்", "google",
            "கூகுள்ல", "google", "குரோம்", "chrome", "டெலிகிராம்", "telegram", "வாட்ஸ்அப்", "whatsapp", "வாட்ஸ்ஆப்", "whatsapp", "வாட்ஸப்", "whatsapp", "ஜிமெயில்", "gmail",
            "பேஸ்புக்", "facebook", "இன்ஸ்டாகிராம்", "instagram", "கேமரா", "camera", "செட்டிங்ஸ்", "settings", "மேப்", "maps", "மேப்ஸ்", "maps",
            "ஓபன்", "open", "திற", "open", "திறக்கவும்", "open", "ப்ளே", "play", "பிளே", "play", "போடு", "podu", "போடுங்க", "podu", "பாட்டு", "songs", "பாடல்", "songs",
            "பாடல்கள்", "songs", "சாங்", "song", "சாங்ஸ்", "songs", "பண்ணு", "pannu", "பண்ணுங்க", "pannu", "நிறுத்து", "stop", "பாஸ்", "pause", "அடுத்த", "next",
            "சவுண்ட்", "volume", "வால்யூம்", "volume", "தேடு", "search", "சர்ச்", "search", "மூடு", "close", "மணி", "time", "நேரம்", "time", "என்ன", "what",
            "paly", "play", "played", "play", "playing", "play", "thira", "open", "thiranthu", "open", "opened", "open", "podunga", "podu", "poda", "podu", "podu", "podu",
            "paattu", "songs", "pattu", "songs", "paatu", "songs", "song", "song", "niruthu", "stop", "nirutu", "stop", "adutha", "next", "thedu", "search",
            "moodu", "close", "sound", "volume", "enna", "what", "mani", "time", "insta", "instagram", "watsapp", "whatsapp",
            "குரோம்ல", "chrome", "குரோமில்", "chrome", "க்ரோம்", "chrome", "க்ரோம்ல", "chrome", "கூகுளில்", "google", "தேடி", "search", "தேடுங்க", "search", "தேடவும்", "search",
            "searching", "search", "surch", "search", "serch", "search", "theedu", "search", "thedi", "search", "crome", "chrome", "krome", "chrome",
            "கால்", "call", "அழை", "call", "அழைக்கவும்", "call", "calling", "call", "போன்", "phone", "ஃபோன்", "phone", "வீடியோ", "video", "வைஃபை", "wifi", "ப்ளூடூத்", "bluetooth",
            "கேலரி", "gallery", "கால்குலேட்டர்", "calculator", "காலண்டர்", "calendar", "ஃபோட்டோஸ்", "photos", "ஓப்பன்", "open", "ஒபன்", "open"};
        for (int i = 0; i < pairs.length; i += 2) ENGLISH.put(pairs[i], pairs[i + 1]);
    }
    /** Words that carry no meaning in a command. */
    private static final Set<String> FILLERS = set("pannu", "panu", "pannunga", "pannuda", "panra", "punnu", "please", "poi", "poita", "poitu", "konjam", "ah", "da", "bro",
        "enaku", "enakku", "anuku", "எனக்கு", "போய்", "ஒரு", "oru", "app", "the", "now", "ல", "la", "le", "and", "then", "can", "you", "me", "for");
    private static final Set<String> NO_SONG_NAMED = set("", "song", "songs", "music", "a song", "some song", "some songs", "some music", "any song", "a music", "video", "videos");

    private static Set<String> set(String... words) { return new HashSet<>(Arrays.asList(words)); }

    static String plain(String said) {
        return said.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}\\p{N}+.]+", " ").replaceAll("\\.(?=\\s|$)", "").trim();
    }

    private static final Pattern NAME = Pattern.compile("^(?:(?:hey|hi|ok|okay|ஹே|ஹாய்) )?(?:mark|marc|மார்க்|மார்க)(?: |$)");

    static boolean isCalled(String said) { return NAME.matcher(plain(said)).find(); }

    static String withoutName(String said) { return NAME.matcher(plain(said)).replaceFirst("").trim(); }

    /** Returns null when the words are no command it knows. "maybe" is a bare name: do it only if an app is called exactly that. */
    static Act parse(String said) {
        List<String> all = new ArrayList<>(), words = new ArrayList<>();
        for (String w : withoutName(said).replace("you tube", "youtube").replace("whats app", "whatsapp").split(" ")) {
            w = ENGLISH.getOrDefault(w, w);
            if (w.isEmpty()) continue;
            all.add(w);
            if (!FILLERS.contains(w)) words.add(w);
        }
        String text = String.join(" ", words);
        if (words.isEmpty() || words.size() > 14) return null;

        Act search = search(all);
        if (search != null) return search;
        if (!words.contains("open") && !words.contains("play")) {
            int call = Math.max(all.lastIndexOf("call"), all.contains("phone") && all.size() > 2 && !text.equals("phone") ? all.lastIndexOf("phone") : -1);
            if (call >= 0 && (all.indexOf("call") == 0 || all.indexOf("phone") == 0 || call >= all.size() - 3 || text.startsWith("make "))) {
                boolean video = words.contains("video"), whatsapp = words.contains("whatsapp");
                words.removeAll(set("call", "phone", "video", "whatsapp", "to", "make", "a", "podu", "ku", "kku", "kum", "in", "on", "number", "voice"));
                String who = String.join(" ", words);
                if (who.matches("[+\\d .]+")) who = who.replaceAll("[ .]", "");
                if (!who.isEmpty() && words.size() <= 4) return new Act(video ? "video_call" : whatsapp ? "whatsapp_call" : "call", who);
                return null;
            }
        }
        if (text.matches("(hello|hi|hey|vanakkam|வணக்கம்|ஹலோ)( mark)?|how are|how are (doing|today)|(epdi|eppadi) (iruka|irukka|iruke|irukinga)|எப்படி (இருக்க|இருக்கே|இருக்கீங்க)")) return new Act("chat", "hello");
        if (text.matches("(who are|what is your name|your name( what)?|un (name|peru|per) (what|enna)|nee? (yaru|yaaru)|நீ யாரு?|உன் பேரு? (what|என்ன))")) return new Act("chat", "name");
        if (text.matches("(thanks?|thank|nandri|நன்றி|super|good job)( mark)?")) return new Act("chat", "thanks");
        if (text.matches(".*\\b(battery|charge)\\b.*") && words.size() <= 5 && !words.contains("open")) return new Act("battery", "");
        if (text.matches("(what )?(is )?(today )?(date|day)( (what|is|today))*|today (what )?(date|day)( what)?")) return new Act("date", "");
        if (words.contains("volume") && words.size() <= 5 || text.matches("(un)?mute")) return volume(text);
        if (text.matches("(stop|pause)( (it|song|songs|music|video))?|(song|songs|music|video) (stop|pause)")) return new Act("media", "pause");
        if (text.matches("(play|resume|continue)|(song|music) (resume|continue)")) return new Act("media", "play");
        if (text.matches("next( (song|songs|video|one))?( (play|podu))?")) return new Act("media", "next");
        if (text.matches("(previous|last|back)( (song|songs|video))( (play|podu))?|previous")) return new Act("media", "previous");
        if (text.matches("stop listening|listening stop")) return new Act("stop_listening", "");
        if (text.matches("(go )?(to )?home( screen)?( po)?")) return new Act("home", "");
        if (text.matches("(what )?time( (is it|what))?|what (is )?time( is it)?")) return new Act("time", "");

        boolean store = text.contains("play store") || text.contains("playstore");
        boolean open = words.contains("open"), play = (words.contains("play") || words.contains("podu")) && !store;
        if (play && !words.contains("alarm") && !words.contains("timer")) {
            words.removeAll(set("play", "podu", "open", "youtube", "in", "on", "from"));
            String song = String.join(" ", words);
            return new Act("play", NO_SONG_NAMED.contains(song) ? ANY_SONGS : song);
        }
        int at = all.indexOf("open"); // "open X", or "X open pannu", where the last words are often misheard
        if (open && (at == 0 || at >= all.size() - 3)) {
            words = at == 0 ? words.subList(1, words.size()) : words.subList(0, words.indexOf("open"));
            return words.isEmpty() || words.size() > 4 ? null : new Act("open", String.join(" ", words));
        }
        if (words.contains("close") && words.size() <= 4) return new Act("home", "close");
        return words.size() <= 3 ? new Act("maybe", text) : null;
    }

    private static final Set<String> SITES = set("chrome", "google", "browser", "youtube", "internet");
    /** Words around a search that are no part of what is searched. */
    private static final Set<String> AROUND = set("search", "open", "i", "want", "to", "need", "in", "on", "for", "about", "a", "la", "le", "ல", "poi", "poita", "poitu", "போய்", "nu", "nnu", "ன்னு", "னு",
        "pathi", "patthi", "pathy", "பத்தி", "பற்றி", "panni", "pani", "panna", "panu", "pannu", "pannunga", "banu", "bannu", "punnu", "பண்ணி", "kaatu", "kattu", "kaami", "காட்டு", "kudu", "kodu", "குடு",
        "paaru", "paru", "பாரு", "paathu", "sollu", "சொல்லு", "please", "can", "could", "you", "me", "and", "then", "the", "app", "da", "bro", "konjam", "enaku", "enakku", "anuku", "எனக்கு", "ah", "tab", "new", "it", "something");
    private static final Set<String> LOOK = set("paaru", "paru", "பாரு", "kaatu", "kattu", "காட்டு");

    private static Act search(List<String> all) {
        int at = all.indexOf("search");
        boolean site = all.stream().anyMatch(SITES::contains);
        if (at < 0 && !(site && !all.contains("open") && all.stream().anyMatch(LOOK::contains))) return null;
        if (at >= 0) { // "search" is the command only at the start or the end: not "the police search goes on"
            boolean start = all.subList(0, at).stream().allMatch(w -> AROUND.contains(w) || SITES.contains(w));
            boolean end = all.subList(at + 1, all.size()).stream().allMatch(w -> AROUND.contains(w) || SITES.contains(w));
            if (!start && !end) return null;
        }
        List<String> what = new ArrayList<>(all);
        boolean tube = what.contains("youtube");
        what.removeAll(SITES);
        while (!what.isEmpty() && AROUND.contains(what.get(0))) what.remove(0);
        while (!what.isEmpty() && AROUND.contains(what.get(what.size() - 1))) what.remove(what.size() - 1);
        what.remove("search");
        return what.isEmpty() ? null : new Act(tube ? "search_youtube" : "search_google", String.join(" ", what));
    }

    /** A question can be looked up on Google when there is no Gemini key. */
    static boolean isQuestion(String said) {
        return plain(said).matches("(.* )?(what|who|how|why|when|where|which|whose|enna|yaar|yaaru|yaru|epdi|eppadi|evlo|evalavu|enga|eppo|yen|என்ன|யார்|யாரு|எப்படி|எங்க|எங்கே|எவ்ளோ|எவ்வளவு|எப்போ|ஏன்|meaning|rate|price|weather|news|score)( .*)?");
    }

    private static Act volume(String text) {
        if (text.equals("mute")) return new Act("volume", "0");
        Matcher number = Pattern.compile("\\d+").matcher(text);
        if (number.find()) return new Act("volume", String.valueOf(Math.min(100, Integer.parseInt(number.group().substring(0, Math.min(3, number.group().length()))))));
        if (text.matches(".*\\b(mute|off|zero)\\b.*") && !text.contains("unmute")) return new Act("volume", "0");
        if (text.matches(".*\\b(full|max|maximum)\\b.*")) return new Act("volume", "100");
        if (text.matches(".*\\b(down|low|lower|less|reduce|decrease|kammi|korai|kurai)\\b.*") || text.matches(".*(குறை|கம்மி).*")) return new Act("volume", "down");
        return new Act("volume", "up");
    }

    /** How well a spoken name fits an app's name: 0 not at all, 100 the same. */
    static int fits(String target, String label) {
        String t = plain(target), n = plain(label), t1 = t.replace(" ", ""), n1 = n.replace(" ", "");
        if (t1.isEmpty() || n1.isEmpty()) return 0;
        if (t1.equals(n1)) return 100;
        if (n.startsWith(t + " ")) return 90;
        if (n.endsWith(" " + t)) return 85; // "chrome" is Google Chrome
        if (t.startsWith(n + " ")) return 70;
        if (t1.length() >= 5 && n1.startsWith(t1)) return 65;
        return t1.length() >= 5 && distance(t1, n1) <= t1.length() / 5 ? 60 : 0;
    }

    /** A name as it sounds, so that "Amma", "ammaa" and a transliterated அம்மா are the same. */
    static String sound(String latin) {
        return latin.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]", "").replace("zh", "l").replace("ph", "f").replace("ee", "i").replace("oo", "u").replace("w", "v")
            .replaceAll("([tdskgbc])h", "$1").replace("c", "s").replace("d", "t").replace("b", "p").replace("g", "k").replaceAll("(.)\\1+", "$1").trim();
    }

    /** How well a spoken name fits a contact: 0 to 100. The Tamil ending "to" is taken off: ammavukku, Ravikku. */
    static int fitsPerson(String said, String contact) {
        String all = sound(contact);
        int best = 0;
        for (String t : new String[]{sound(said), sound(said.replaceFirst("(?i)(vu|u|i)?k?ku(m|t)?$", "")), sound(said.replaceFirst("(?i)k?ku(m|t)?$", ""))}) {
            if (t.length() < 2) continue;
            int fit = all.equals(t) || all.replace(" ", "").equals(t.replace(" ", "")) ? 100 : all.startsWith(t + " ") ? 90 : (" " + all + " ").contains(" " + t + " ") ? 85
                : t.length() >= 5 && distance(t, all) <= 1 || t.length() >= 4 && all.startsWith(t) ? 60 : 0;
            best = Math.max(best, fit);
        }
        return best;
    }

    private static final Pattern CALLED = Pattern.compile("(?:.* )?(?:hey|hi|ok|okay) mark(?: (.*))?|(?:hey|hi) march|(?:\\S+ )?mark (next|stop|pause|volume up|volume down)( .*)?|(?:(?:a|the|hay|they|he) )?mark");

    /** For the small ear: null if Mark is not called in these words, else the command after his name, or "". */
    static String calledIn(String words) {
        Matcher m = CALLED.matcher(words);
        if (!m.matches()) return null;
        Matcher command = Pattern.compile("(next|stop|pause|volume up|volume down)\\b.*").matcher(m.group(2) != null ? m.group(2) : m.group(1) != null ? m.group(1) : "");
        return command.matches() ? command.group(1) : "";
    }

    /** With YouTube in front, a bare title or singer is something to play. A question is not. */
    static String titleIn(String said, boolean called) {
        String t = withoutName(said);
        if (t.isEmpty() || t.split(" ").length > 6 || t.matches("(.* )?(what|who|how|why|when|where|which|enna|yaar|yaaru|epdi|eppadi|evlo|enga|என்ன|யார்|யாரு|எப்படி|எங்க|எவ்ளோ|எப்போ|ஏன்)( .*)?")) return null;
        Matcher m = Pattern.compile("(.*?)(?: (?:pannu|panu|podu|podunga|போடு|பண்ணு|please))*").matcher(t);
        String title = m.matches() ? m.group(1) : t;
        boolean clear = title.matches(".+ (songs?|video|videos|trailer|movie|music|bgm|paattu|pattu|paatu|padam|comedy|பாட்டு|பாடல்|பாடல்கள்|சாங்|சாங்ஸ்|படம்|வீடியோ|காமெடி)");
        return called || clear ? title : null;
    }

    /** Needs a finger on the screen, which Mark does not have. */
    static boolean needsTouch(String said) { return plain(said).matches("(.* )?(scroll|skip|full screen|fullscreen|like|subscribe|click|tap|ஸ்க்ரோல்|ஸ்கிப்)( .*)?") && plain(said).split(" ").length <= 6; }

    static boolean isYes(String said) { return withoutName(said).matches("(yes|yeah|yep|ok|okay|aama|ama|amam|aamaa|sari|seri|correct|ஆமா|ஆமாம்|சரி|ஓகே|எஸ்)( .{0,12})?"); }
    static boolean isNo(String said) { return withoutName(said).matches("(no|nope|cancel|stop|illa|illai|venam|venda|vendam|vena|வேண்டாம்|வேணாம்|இல்ல|இல்லை|நோ)( .{0,12})?"); }

    private static int distance(String a, String b) {
        int[] row = new int[b.length() + 1];
        for (int j = 0; j < row.length; j++) row[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int corner = row[0];
            row[0] = i;
            for (int j = 1; j < row.length; j++) {
                int next = Math.min(Math.min(row[j], row[j - 1]) + 1, corner + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1));
                corner = row[j];
                row[j] = next;
            }
        }
        return row[b.length()];
    }

    /** The first real video in a YouTube results page, or null. */
    static String firstVideo(String page) {
        Matcher m = Pattern.compile("\"videoRenderer\":\\{\"videoId\":\"([\\w-]{11})\"").matcher(page);
        return m.find() ? m.group(1) : null;
    }
}
