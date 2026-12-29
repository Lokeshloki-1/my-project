/* A normal AI chat with the robot: once he stands, speak to him and he answers out loud. Only a round mic is on the page: nothing is written. Say "search box" and a box to type in comes.
   The answers come from Claude (when this page is opened on claude.ai) or from Gemini (on your own site with
   server.mjs or Netlify and a key). In armour and without it he has two voices. What he is told: robot-chat.js.
   robot3d.js moves his mouth with ROBOT_TALK.level(). */
window.ROBOT_TALK = (() => {
  const boot = document.getElementById("boot"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const form = document.createElement("form"); form.className = "talk"; form.autocomplete = "off";
  form.innerHTML = '<div class="talk__log" role="log" aria-label="Chat" tabindex="0"></div><p class="talk__s" role="status"></p><div class="talk__bar"><button type="button" class="talk__mic" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/><path class="talk__cut" d="M4 4l16 16"/></svg><span>Talk</span></button><button type="button" class="talk__lang" aria-label="Language I listen to" hidden></button><input class="talk__in" type="text" maxlength="500" aria-label="Message" placeholder="Message" /><button class="talk__go">Send</button></div>';
  boot.append(form); const [log, stateEl] = form.children, mic = form.querySelector(".talk__mic"), input = form.querySelector(".talk__in"), langBtn = form.querySelector(".talk__lang");
  // the chat scrolls and is touched by itself: the scene behind does not zoom or move with it
  for (const k of ["wheel", "touchstart", "touchmove", "touchend"]) form.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  function line(who, text) { const p = document.createElement("p"); p.className = "msg msg--" + who; p.textContent = text; log.append(p); while (log.children.length > 60) log.firstChild.remove(); log.scrollTop = log.scrollHeight; return p; }

  // with and without his mask: how the device's own voice is bent, and which of Claude's stands in for it
  const LOOKS = { armour: { pitch: 0.4, rate: 0.92, claude: "rounded", gem: "Charon", hello: "" }, face: { pitch: 0.4, rate: 0.92, claude: "rounded", gem: "Charon", hello: "Mask off." }, mask: { pitch: 0.3, rate: 0.9, claude: "rounded", gem: "Charon", hello: "Mask on." }, lusy: { pitch: 1.12, rate: 1, claude: "airy", gem: "Aoede", hello: "" } };
  // who is here: the robot, nobody (Lucy was sent away; only her name is listened for), or Lucy
  let who = "robot";
  let answering = false, look = "armour", up = false, run = 0, talkingOn = false, misses = 0; const history = [], caps = { ai: null, tts: null, dict: null, gem: false };
  const status = (s) => { stateEl.textContent = s; form.dataset.now = (/^(Listening|Thinking|Speaking|Tap|Click)/.exec(s) || [""])[0].replace("Click", "Tap"); log.scrollTop = log.scrollHeight; };

  /* ---------- what is there to use ---------- */
  let asked = Promise.resolve();
  if (window.claude && typeof window.claude.use === "function") {
    const use = (n) => window.claude.use(n).catch(() => null);
    asked = Promise.all([use("sample").then((x) => { caps.ai = x; }), use("tts").then((x) => { caps.tts = x; if (x) x.onState(({ state }) => { sound.on = state === "speaking"; }); }), use("dictation").then((x) => { caps.dict = x; if (x) wire(x); })]);
  } else if (/^http/.test(location.protocol)) asked = fetch("/api/ask").then((r) => (r.ok ? r.json() : {})).then((r) => { caps.gem = !!r.ready; }).catch(() => {});

  /* ---------- speaking ---------- */
  let loud = false; const sound = { get on() { return loud; }, set on(v) { loud = v; if (v && answering) status("Speaking"); }, pulse: 0, level: -1 };      // "Speaking" is shown only when his voice is really heard
  let turn = 0, ac = null, src = null;
  // robot-lines.js: what is always said in the same words is recorded. Playing it does not close Claude's listener, as Claude's voice would
  const clips = {}, line1 = (text) => (!caps.gem && window.LINES && window.LINES[who === "lusy" ? "lusy" : "robot"][text.trim()]) || "", clip = (f) => { const a = clips[f] = clips[f] || new Audio("voice/" + f); a.preload = "auto"; return a; };
  if (window.LINES) for (const f of ["robot1.mp3", "robot4.mp3", "lusy1.mp3"]) clip(f);
  let playing = null;
  function recorded(file, my) {
    return new Promise((res) => {
      const a = playing = clip(file); let done = false, at = 0, late = setTimeout(() => end(false), 4000);
      const over = () => { if (my === turn && !a.ended && ((a.paused && document.hidden) || a.currentTime > at)) { at = a.currentTime; late = setTimeout(over, 1500); } else end(true); };      // it was held while the page was hidden: the rest is still to come
      const end = (ok) => { if (done) return; done = true; clearTimeout(late); a.onplaying = a.onended = a.onerror = a.onpause = null; if (!a.paused) a.pause(); if (my === turn) sound.on = false; res(ok); };
      a.onplaying = () => { if (my !== turn) return end(true); clearTimeout(late); late = setTimeout(over, (a.duration || 20) * 1000 + 3000); sound.on = true; };
      a.onended = () => end(true); a.onerror = () => end(false); a.onpause = () => { if (my !== turn) end(true); };
      try { a.currentTime = 0; } catch (_) {} Promise.resolve(a.play()).catch(() => end(false));
    });
  }
  function hush() { turn++; sound.on = false; sound.level = -1; if (playing) playing.pause(); try { caps.tts && caps.tts.stop(); } catch (_) {} try { src && src.stop(); } catch (_) {} if ("speechSynthesis" in window) speechSynthesis.cancel(); }
  function man() {
    const all = speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
    for (const re of [/(guy|andrew|brian|christopher|eric|roger|davis).*(natural|online)/i, /google uk english male/i, /microsoft (guy|david|mark|ryan|james)/i, /\bdaniel\b/i, /en-(us-x-(iol|iom|tpd)|gb-x-(rjs|gbb|gbd)|in-x-(end|ene))/i, /\b(alex|aaron|arthur|fred|tom|rishi)\b/i, /\bmale\b/i]) { const v = all.find((x) => re.test(x.name)); if (v) return v; }
    return all.find((v) => /US/i.test(v.lang)) || all[0] || null;
  }
  function woman() {
    const all = speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
    for (const re of [/(aria|jenny|ava|emma|neerja|sonia|libby|michelle).*(natural|online)/i, /google uk english female/i, /microsoft (zira|heera|hazel|susan)/i, /\b(samantha|karen|moira|tessa|veena|victoria)\b/i, /en-(us-x-(iob|iog|sfg|tpc|tpf)|gb-x-(gba|gbc|gbg|fis)|in-x-(ena|enc|ahp|cxx))/i, /female/i]) { const v = all.find((x) => re.test(x.name)); if (v) return v; }
    return all.find((v) => /US/i.test(v.lang)) || all[0] || null;
  }
  const SOFT = window.PRODUCTS;                                     // robot-products.js: the software Lucy presents
  const T = window.TONGUES, tongue = T.tongue;                    // robot-tongues.js
  // the device's best voice for a language: a natural one first, then one that sounds like who is speaking
  function native(own) {
    const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").split("-")[0] === own), tag = T.tag(own).toLowerCase(), her = /female|valluvar|pallavi|swara|shruti|sobhana|sapna|tanishaa|kalpana|heera|elvira|denise|katja|elsa|francisca|nanami|sunhi|xiaoxiao|svetlana|zariyah/i, him = /(^|[^e])male|valluvar|madhur|mohan|midhun|gagan|bashkar|hemant|alvaro|henri|conrad|diego|antonio|keita|injoon|yunxi|dmitry|hamed/i;
    const worth = (v) => (/natural|online|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + ((who === "lusy" ? her : him).test(v.name) ? 3 : 0) + (v.lang.toLowerCase().replace("_", "-") === tag ? 1 : 0); return all.sort((a, b) => worth(b) - worth(a))[0];
  }
  // the device's own voice, made deep; false if it has none
  function device(text, my, lively) {
    if (!("speechSynthesis" in window)) return Promise.resolve(false);
    const own = tongue(text), all = speechSynthesis.getVoices(), voice = own === "en" ? (who === "lusy" ? woman() : man()) : native(own); if (own !== "en" && all.length && !voice) return Promise.resolve(null);      // it cannot speak this language: at once to the next voice
    const parts = text.split(/(?<=[.!?।؟])\s+|(?<=[。！？])/).filter(Boolean), L = LOOKS[look];
    return wait(80).then(() => my !== turn ? true : new Promise((res) => {      // Chrome drops what is said right after a cancel
      let left = parts.length, began = false, done = false; const end = () => { if (done) return; done = true; clearTimeout(guard); if (my === turn) sound.on = false; res(began); }, guard = setTimeout(end, text.length * (/^(ja|zh|ko)$/.test(own) ? 300 : 95) + 4000);
      setTimeout(() => { if (!began) { if (my === turn) speechSynthesis.cancel(); end(); } }, 3500);
      for (const part of parts) {
        const u = new SpeechSynthesisUtterance(part); u.lang = voice ? voice.lang : own === "en" ? "en-US" : T.tag(own); if (voice) u.voice = voice; u.pitch = own !== "en" ? (who === "lusy" ? 1.05 : 0.9) : lively && who === "robot" ? 0.9 : L.pitch; u.rate = own !== "en" ? 1 : lively ? 1.1 : L.rate;      // a deep, slow voice blurs the words of other languages
        u.onstart = () => { began = true; if (my === turn) sound.on = true; }; u.onboundary = () => { sound.pulse = performance.now(); };
        u.onend = () => { if (my === turn) sound.on = false; if (--left === 0) end(); }; u.onerror = end; speechSynthesis.speak(u);
      }
    }));
  }
  const canSpeak = (text) => !deaf && "speechSynthesis" in window && speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(tongue(text)));
  async function gemini(text, my) {                                // if it is slow, the device's own voice speaks instead
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") await Promise.race([ac.resume(), wait(600)]); if (ac.state !== "running") return false;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), canSpeak(text) ? (since ? Math.max(500, 2000 - (performance.now() - since)) : 2500) : 15000), r = await fetch("/api/voice", { method: "POST", signal: stop.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 1700), voice: LOOKS[look].gem }) }).finally(() => clearTimeout(late)); if (!r.ok) return false;
    const buf = await ac.decodeAudioData(await r.arrayBuffer()); if (my !== turn) return true;
    await new Promise((res) => {
      src = ac.createBufferSource(); const an = ac.createAnalyser(), wave = new Uint8Array(an.fftSize = 512); src.buffer = buf; src.connect(an).connect(ac.destination);
      const tick = setInterval(() => { if (my !== turn) return end(); an.getByteTimeDomainData(wave); let s = 0; for (const x of wave) s += (x - 128) ** 2; sound.level = Math.min(1, Math.sqrt(s / wave.length) / 22); }, 40), guard = setTimeout(() => end(), buf.duration * 1000 + 1500);
      const end = () => { clearInterval(tick); clearTimeout(guard); if (my === turn) { sound.level = -1; sound.on = false; } res(); }; src.onended = end; src.start(); sound.on = true;
    }); return true;
  }
  let since = 0;                                                    // when you stopped talking: his voice should begin within 2 seconds of it
  let deaf = false, failed = 0, spoken = "";                                               // the device has no voice: no need to wait for it each time
  async function speak(text, lively) {
    hush(); const my = turn; spoken = text;
    { const file = line1(text); if (file && await recorded(file, my)) return true; if (my !== turn) return true; }
    if (caps.gem && await gemini(text, my).catch(() => false)) return true; if (my !== turn) return true;
    if (!deaf) { const t0 = performance.now(); let ok = await device(text, my, lively); if (ok === false && performance.now() - t0 < 1500 && live && !lively && my === turn && canSpeak(text)) ok = await device(text, my, lively);      // once more: the other voice would close the mic
      if (ok) failed = 0; if (ok || my !== turn) return true; if (ok === false && ++failed > 1) deaf = true; }
    if (lively && live) return false; await shut(); if (my !== turn) return true;      // Claude's voice cannot speak while Claude's listener is open
    await Promise.race([asked, wait(6000)]); if (my !== turn) return true;
    for (let go = 0; caps.tts && go < 2; go++) {
      try { await caps.tts.speak(text.slice(0, 2000), { voice: LOOKS[look].claude, rate: lively ? 1.15 : 1, language: tongue(text) }); return true; }
      catch (e) { const why = e && e.code; if (my !== turn || why === "viewer_stopped") return true; if (why === "not_granted") caps.tts = null; else if (why === "rate_limited") break; else if (!go) { await wait(900); if (my !== turn) return true; } }
    }
    return my !== turn;
  }
  // how open his mouth is now, 0 to 1
  function level() {
    if (!sound.on) return 0; if (sound.level >= 0) return sound.level;
    const t = performance.now() / 1000, word = Math.exp(-(performance.now() - sound.pulse) / 140); return Math.max(word * 0.9, (0.15 + 0.7 * Math.abs(Math.sin(t * 11))) * (0.55 + 0.45 * Math.sin(t * 3.1)));
  }

  /* ---------- answering ---------- */
  // the box to type in is away until you ask for it ("open the search box"), and goes when you say so ("close the search box"); true if that was all you said
  const BOX = /\b(search|se?a?rch|chat|message|text|typing)\s*(box|bar)\b|(சர்ச்|செர்ச்|சேர்ச்|ஸர்ச்|சாட்|தேடல்|தேடும்)\s*-?\s*(பாக்ஸ்|பார்|பாக்|பெட்டி)/i, AWAY = /\b(close|hide|remove|away|off|don'?t|no|vend?[ao]m|venam|vena|moodu|edu|eduthu)\b|வேண்டாம்|வேணாம்|வேண்டா|வேணா(?!ும்)|மூடு|க்ளோஸ்|குளோஸ்|எடு|ரிமூவ்|மறை/i, ABOUT = /\b(what|how|why|who|when|which|enna|epp?adi|en)\b|என்ன|எப்படி|ஏன்/i;
  const boxed = (on) => form.classList.toggle("box", on);
  // "Hey Lucy", however the listener writes it: what was said after her name, or null if she was not called
  const HER = "lu+[csz]+(?:y|i|ie|ee|ey|ia)|loo+[csz]+(?:y|i|ie|ee|ey)|lucky|ல[ூுொ]+[சஸஷ]்?[சஸ]?[ிீ]|லக்கி|ल[ुू][सश][िी]|ల[ుూ][సశష][ిీ]|ല[ുൂ][സശഷ][ിീ]|ಲ[ುೂ][ಸಶಷ][ಿೀ]|ল[ুূ][সশষ][িী]|લ[ુૂ][સશ][િી]|люси|ルーシー|露西|루시|لوسي", HI = "hey+|hay|hei|hi+|hello|hallo|helo|okay|ok|a|ஹே+(?:ய்)?|ஹெய்|ஹேய்|ஏ(?:ய்)?|ஹாய்|ஹாய|ஹலோ|ஹெலோ|ஹலே|हे|हाय|हेलो|हैलो|హే|హాయ్|హలో|ഹേ|ഹായ്|ഹലോ|ಹೇ|ಹಾಯ್|ಹಲೋ|হে|হাই|হ্যালো|hola|salut|эй|привет", CALLED = new RegExp(`(?:^|\\s)(?:${HI})\\s*(?:${HER})(?=\\s|$)`, "i"), ALONE = new RegExp(`^(?:(?:say|open|please|call|ஓபன்|ஓப்பன்)\\s+)?(?:${HER})(?=\\s|$)`, "i");
  const plain = (q) => q.replace(/[.,!?'"।]/g, " ").replace(/\s+/g, " ").trim();
  const OPENS = /(^|\s)(open|start|launch|call|bring|show|ஓபன்|ஓப்பன்|திற|திறங்க|கூப்பிடு|கூப்பிடுங்க|வர ?சொல்லு|ओपन|खोलो|खोलिए|बुलाओ|ఓపెన్|ഓപ്പൺ|ഓപ്പണ്‍|ഓപ്പൻ|ಓಪನ್|ওপেন|খোলো)(?=\s|$)/i, NAMED = new RegExp(`(^|\\s)(?:${HER})(?:ய|யை|யைக்|யக்)?(?=\\s|$)`, "i"), NOT = /\b(don['’ ]?t|do not|not|vend?[ao]m|venam|vena)\b|வேண்டாம்|வேணாம்|^(what|how|why|who|when)\b/i;      // "Iron Man, open Lucy"
  // once he has introduced her (gesture control is over), her name anywhere in what anyone says is enough, also as the mic often mishears it
  let told = false; const NEAR = /^((hey|hi|hello|say|open|ok|okay|ஹே|ஹாய்|ஹலோ) )?(lucid|juicy|lousy|lossy|lucifer|louise?|louie|lisi|lissy|losi|lushi|rusi|roosy|nusi|loose|lose it|loose it|lucas|lucy's|லூசு|லூஸ்|லூஸு|லூயிஸ்|லூயி|லூசியா|ரூசி|லுசு)( (open|வா|ஓபன்|pannu|பண்ணு))*$/i;
  const nearly = (t) => (told && who === "robot" && !NOT.test(t) && ((NAMED.test(t) && t.split(" ").length < 12) || NEAR.test(t)) ? "" : null);
  function called(q) { const t = plain(q); if (NAMED.test(t) && OPENS.test(t) && !NOT.test(t) && t.split(" ").length < 10) return ""; const m = CALLED.exec(t) || (!/^(lucky|லக்கி)/i.test(t) && ALONE.exec(t)); return m ? t.slice(m.index + m[0].length).trim().replace(/^(to )?(open|come|ஓபன்|ஓப்பன்|வா|வாங்க)( here| up| pannu| panu| பண்ணு| பண்ணுங்க)?$/i, "") : nearly(t); }
  // "gesture control off", "Jarvis, turn off", "ஜார்விஸ் ஆஃப் பண்ணு": gesture control ends
  const OFF = "off|of|stop|close|shut ?down|switch off|turn off|bye|goodbye|ஆஃப்|ஆப்|ஆஃப|ஆஃபு|ஓஃப்|ஸ்டாப்|நிறுத்து|க்ளோஸ்|குளோஸ்|மூடு|பை|ऑफ|ऑफ़|बंद|ఆఫ్|ఆపు|ഓഫ്|ಆಫ್|অফ|বন্ধ", OFFS = new RegExp(`(?:^|\\s)(?:${OFF})(?=\\s|$)`, "i"), HIM = /\b(jarvis|jarvi|service|controls?|camera|gestures?|gest[aeo]r|jest[aeo]r|guest(ure|er)|gaster|guster|iron ?man|robot)\b|कंट्रोल|कण्ट्रोल|जेस्चर|आयरन|కంట్రోల్|కంట్రోల|జెస్చర్|കൺട്രോൾ|കണ്‍ട്രോള്‍|ಕಂಟ್ರೋಲ್|কন্ট্রোল|கண்ட்ரோ|கன்ட்ரோ|கண்ட்றோ|கேமரா|ஜார்?வி[ஸஷச]|ஜா[ர்]*வீஸ்|கெஸ்ட|ஜெஸ்ட|ஜஸ்ட[ரச]|கெஸ்ச|ஜெஸ்ச|அய[னர]்?\s?மேன்|அயன்மேன்|ஐயன்|ரோபோ/i, ONLY = /^(please )?(turn off|switch off|shut ?down|(turn|switch) (it|yourself) off|off( pannu| panu| pannunga)?|(ஆஃப்|ஆப்)( பண்ணு| பண்ணுங்க| பண்ணிடு)?)$/i;
  const ends = (q, name) => { const t = plain(q); return ONLY.test(t) || (name.test(t) && OFFS.test(t) && !/\b(don ?t|do not|never|not)\b/i.test(t) && !/^(what|how|why|who|when|which|is|are|can)\b|என்ன(?=\s|$)|எப்படி|ஏன்/i.test(t) && t.split(" ").length < 10); };
  const MORE = /(^|\s)(closed?|closer|closing|clothes|remove|hide|end|finish|disable|enough|மூடிடு|எடுத்துடு|எடு|ரிமூவ்|முடி)(?=\s|$)/i, closes = (q) => { const t = plain(q); return CONTROL.test(t) && MORE.test(t) && !NOT.test(t) && !/^(what|how|why|who|when|which|is|are|can|did|does)\b|என்ன(?=\s|$)|எப்படி|ஏன்/i.test(t) && t.split(" ").length < 10; };
  // his own answer says that it is off, though your words were not understood as the command: then it really goes off
  const saysOff = (a) => { const t = plain(a); return who === "robot" && up && !boot.classList.contains("ended") && CONTROL.test(t) && /(^|\s)(off|closed|closing|stopped|disabled|ஆஃப்|ஆப்|மூடி\S*|நிறுத்தி\S*)(?=\s|$)/i.test(t) && !/\b(say|if|when|want|would|can|could|cannot|not|how|to turn)\b|n't|சொல்|என்றா|னா(?=\s|$)/i.test(a) && t.split(" ").length < 16; };
  // "gesture control on": it comes back for the next person
  const CONTROL = /\b(controls?|camera|gestures?|gest[aeo]r|jest[aeo]r|gaster|guster)\b|கண்ட்ரோ|கன்ட்ரோ|கண்ட்றோ|கேமரா|கெஸ்ட|ஜெஸ்ட|ஜெஸ்ச|கெஸ்ச|कंट्रोल|जेस्चर|कैमरा/i, ONS = /(^|\s)(on|start|opens?|opened|opening|open up|again|activate|enable|திற|தொறந்|ஆன்|ஆண்|ஸ்டார்ட்|ஓபன்|ஓப்பன்|ऑन|शुरू|चालू)(?=\s|$)/i;
  const begins = (q) => { const t = plain(q); return CONTROL.test(t) && ONS.test(t) && !OFFS.test(t) && !NOT.test(t) && t.split(" ").length < 9; };
  function command(q, my) {
    const tamil = tongue(q) === "ta";
    const to = T.wanted(q); if (to) lang(to);      // "speak in Hindi": from now on he listens in Hindi; the AI answers in it by itself
    if (who === "lusy") { if (!ends(q, new RegExp(HER, "i"))) return shows(q, my); answering = true; const text = tamil ? "சரி, பை." : "Okay, bye."; line("ai", text); status(""); speak(text).then(() => { if (my === run) sleep(); }); return true; }
    const her = called(q); if (her === "" || (her && (told || CALLED.test(plain(q))))) { wake(her, tongue(q)); return true; }
    if (ends(q, HIM) || closes(q)) { status(""); end(); return true; }
    if (begins(q) && window.ROBOT_CAMERA) { if (window.ROBOT_CAMERA.on) { say(tamil ? "கெஸ்ச்சர் கண்ட்ரோல் ஆன்ல தான் இருக்கு." : "Gesture control is already on.", my); return true; } boot.classList.remove("ended"); boot.classList.add("gest"); told = false; window.ROBOT_CAMERA.again(); window.ROBOT_CAMERA.open(); say(tamil ? "சரி, கெஸ்ச்சர் கண்ட்ரோல் ஆன்." : "Gesture control on.", my); return true; }
    if (!BOX.test(q) || ABOUT.test(q) || q.split(/\s+/).length > 9) return false; const on = !AWAY.test(q), ta = tongue(q) === "ta"; boxed(on); if (on) { if (window.ROBOT_HANDS && window.ROBOT_HANDS.burned()) window.ROBOT_HANDS.unburn(); input.focus({ preventScroll: true }); }
    say(on ? (ta ? "இதோ, சர்ச் பாக்ஸ்." : "Here is the search box.") : (ta ? "சரி, எடுத்துட்டேன்." : "Okay, it's gone."), my); return true;
  }
  // "what software do you have", "open CRM": the tabs open at once and she explains. In a language she has no words ready for, the AI does the talking
  let wish = null, own = "en"; const TANGLISH = /\b(enna|iruk\w*|kattu\w*|kaat+u\w*|sollu\w*|pannu\w*|panunga|pathi|paka\w*|paar?k\w*|ella\w*|la|ku)\b/i;
  function shows(q, my) {
    const a = wish = SOFT.find(q); own = TANGLISH.test(q) ? "ta" : q.trim().split(/\s+/).length < 3 && tongue(q) === "en" ? hears : tongue(q); if (!a) return false; SOFT.act(a);
    if (a.quiet) { status(""); answering = false; if (my === run && talkingOn) listen(); return true; } if (!/^(en|ta)$/.test(own) && (caps.ai || caps.gem)) return false;
    const text = SOFT.speech(a, own); history.push([q, text]); if (history.length > 6) history.shift(); say(text, my); return true;
  }
  // what she wrote, without the mark that opens a tab
  const bared = (t) => { if (who !== "lusy") return t; const m = SOFT.mark(t); if (m.act) { if (!wish) SOFT.act(m.act); wish = wish || m.act; } return m.text; };
  // audio: a recording for Gemini, which hears by itself which language it is and writes it down
  async function ask(q, audio) {
    q = q.trim(); if (!q && !audio) return; if (q && who === "none") return calls(q); const my = ++run; ear(false); hush(); answering = true; boot.classList.add("talked"); if (q) line("me", q); input.value = ""; if (q && command(q, my)) return; status("Thinking"); since = performance.now();
    let text = "", box = null, early = null, begun = ""; await Promise.race([asked, wait(4000)]); if (my !== run) return;
    if (caps.ai) try { const r = await caps.ai(window.buildPrompt(q, history, false, who), { modelTier: "quick", cache: false, onText: ({ text: t }) => { if (my !== run || (who === "lusy" && SOFT.half(t))) return; t = bared(t); box = box || line("ai", ""); box.textContent = t;
      if (!early && canSpeak(t)) { const m = /^[\s\S]{12,}?(?:[.!?।؟](?=\s)|[。！？])/.exec(t); if (m && t.length > m[0].length + 3) { begun = m[0]; early = speak(begun).catch(() => false); } }      // the first sentence is said while the rest is still being written
      log.scrollTop = log.scrollHeight; } }); text = ((r && r.text) || "").trim(); } catch (e) { if (e && e.code === "not_granted") caps.ai = null;  }
    else if (caps.gem) try { const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(audio ? { audio, history, who } : { q, history, who }) }); if (r.ok) { const a = await r.json(); if (my !== run) return; text = (a.text || "").trim(); if (audio) { q = (a.heard || "").trim(); if (!q) return heard(""); if (who === "none") return calls(q); misses = 0; line("me", q); if (command(q, my)) return; } } } catch (_) { /* told below */ }
    if (my !== run) { if (box && !text) box.remove(); return; } if (text) text = bared(text).trim(); if (!text && who === "lusy" && wish) text = SOFT.speech(wish, own);
    if (!text) { if (box) box.remove(); return say(caps.ai || caps.gem ? "Sorry, I couldn't answer just now. Please send it again." : "I can't answer here yet, because no AI is connected to this page.", my); }
    if (saysOff(text)) { if (box) box.remove(); status(""); return end(); }
    if (!caps.dict) { const own = tongue(text); if (own !== hears && !T.names(q) && text.length > 12) lang(own); }      // you changed the language: the ear follows. Claude's listener would need a tap for that, so there only when you ask
    history.push([q, text]); if (history.length > 6) history.shift(); if (box) box.remove(); if (early && text.startsWith(begun)) { const ok = await early; if (my !== run) return; if (ok) return say(text, my, text.slice(begun.length).trim()); } await say(text, my);
  }
  async function say(text, my = ++run, rest = text, then = null) {
    answering = true; line("ai", text); if (rest === text) status(""); const ok = !rest || await speak(rest); since = 0; if (then) then(); if (my !== run) return;
    owed = !ok && caps.tts ? text : ""; status(ok ? "" : owed ? "Click once to hear me" : "No voice on this browser"); if (!talkingOn) return;
    if (window.ROBOT_CAMERA) await Promise.race([window.ROBOT_CAMERA.asked(), wait(15000)]); if (my === run && talkingOn) listen();      // one question at a time: first the camera, then the mic
  }
  /* ---------- after her introduction she tells about the platform (robot-lines.js, "talk"), until you stop her: a touch, "stop", or a question ---------- */
  let tale = 0, telt = false, echo = false; const HALT = /^((ok|okay|please|hey|lucy|stop|wait|enough|pause|quiet|skip|it|that|now|talking|podhum|podum|niruthu|nillu|போதும்|நிறுத்து|நிறுத்துங்க|ஸ்டாப்|வெயிட்|லூசி|லூசீ)( |$))+$/i, CUT = /(^| )(stop|wait|enough|pause|quiet|skip|lucy|lusy|bye|podhum|podum|niruthu|nillu)( |$)|நிறுத்து|போதும்|ஸ்டாப்|வெயிட்|லூசி/i;
  const bits = (t) => t.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  // what is left of the words the mic heard without her own voice in front of them
  function yours(t) { const w = bits(t), hers = " " + bits(spoken).join(" ") + " "; let from = 0; for (let i = w.length - 3; i >= 0; i--) if (hers.includes(" " + w.slice(i, i + 3).join(" ") + " ")) { from = i + 3; break; } return w.slice(from).join(" "); }
  // is it really you, and not the end of her own sentence, badly heard
  function cuts(q) { const w = bits(q), said = new Set(bits(spoken)), known = w.filter((x) => said.has(x)).length / (w.length || 1); return CUT.test(q) || (w.length > 1 && known <= 0.5 && !!SOFT.find(q)) || (w.length > 2 && known <= 0.5); }
  async function tells(my, hello) {
    const all = Object.keys(window.LINES.talk), en = tongue(hello) === "en"; telt = true; tale = my; answering = true; all.slice(1).forEach((t, i) => i < 1 && clip(window.LINES.talk[t]));
    if (!en) { line("ai", hello); status(""); await speak(hello); }
    for (let i = en ? 0 : 1; i < all.length - (en ? 0 : 1); i++) {
      while (document.hidden && my === run) await wait(400); if (my !== run) return; hush(); spoken = all.slice(Math.max(0, i - 1), i + 2).join(" "); line("ai", all[i]); echo = true; if (live) { hearing = true; words = settled = ""; }
      if (all[i + 1]) clip(window.LINES.talk[all[i + 1]]); history.length = 0; history.push(["(your introduction)", all[i]]); status("Speaking"); if (!await recorded(window.LINES.talk[all[i]], turn)) break; if (my !== run) return; await wait(300);
    }
    if (my !== run) return; tale = 0; hearing = echo = false; status(""); if (talkingOn) listen();
  }
  const telling = () => tale > 0 && tale === run;
  // she stops at once and listens
  function stops() { tale = 0; run++; hush(); status("Listening"); }
  // Claude's voice may only speak after a click on the page: what was not heard is said again at the next one
  let owed = "";
  addEventListener("click", () => { const text = owed, my = run; if (!text) return; setTimeout(async () => { if (owed !== text || my !== run || talkingOn || input.value) return; owed = ""; const ok = await speak(text); if (my === run) status(ok ? "" : "No voice just now"); }, 60); });

  /* ---------- listening: press Talk once, and he listens again after each answer ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let watch = 0, rec = null, partly = "", hearing = false, words = "", settled = "", quiet = 0;
  function talk(on) { talkingOn = on; misses = 0; if (on) form.classList.remove("nomic"); mic.lastChild.textContent = on ? "Stop" : "Talk"; mic.classList.toggle("on", on); mic.setAttribute("aria-pressed", on); if (!on) { tap = false; ear(false); shut(); if (/^(Listening|Tap)/.test(stateEl.textContent)) status(""); } }
  // Claude's listener may only be opened by a tap, so once open it stays open (live) and what comes while he thinks or speaks is not counted
  let live = false, liveIn = "", tap = false; const shut = async () => { if (!live) return; live = hearing = false; try { await Promise.race([caps.dict.stop(), wait(2500)]); } catch (_) {} };
  function ear(on) { clearTimeout(quiet); clearTimeout(watch); stopTape(); partly = ""; if (on) return; words = settled = ""; hearing = false; if (rec) { const r = rec; rec = null; try { r.abort(); } catch (_) {} } }
  function none(why) { talk(false); form.classList.add("nomic"); status(why); }      // the mic is shown crossed out; the box still comes only when it is asked for
  // no words on the page: only when you press the mic or Send yourself is a problem told, for a few seconds
  let shown = 0; function tell() { form.classList.add("tell"); clearTimeout(shown); shown = setTimeout(() => form.classList.remove("tell"), 7000); }
  // nobody is here: only her name counts, everything else is dropped at once and goes nowhere
  function calls(q) { const rest = called(q); if (rest === null) { status(""); return heard(""); } wake(rest, tongue(q)); }
  async function wake(rest, own) {
    ending = told = false; if (window.ROBOT_CAMERA) window.ROBOT_CAMERA.off(); boxed(false); boot.classList.remove("talked"); const left = who === "robot" && up && window.ROBOT3D && window.ROBOT3D.leave; who = look = "lusy"; run++; ear(false); hush(); history.length = 0; log.textContent = ""; answering = true; const mine = own === "en" && hears !== "en" ? hears : own; const asks = rest.split(" ").length > 1, fly = left ? window.ROBOT3D.leave() : 0;
    if (!talkingOn && !halted) talk(true);                            // on her page the mic is always on
    const my = run; status(""); window.ROBOT_LUSY.load(); if (fly) { boot.classList.add("leaves"); const high = innerWidth < innerHeight ? 36 : 23, s = window.ROBOT3D.sky(); await wait(fly - 600); for (let i = 0; i < 24 && my === run && s.leave && s.h - s.seen < high; i++) await wait(100); boot.classList.remove("leaves"); } if (my !== run) return; boot.classList.add("gone"); const there = window.ROBOT_LUSY.show(asks);      // first Iron Man flies away, then she comes
    setTimeout(() => { if (my !== run) return; if (asks) ask(rest); else if (!telt && window.LINES && window.LINES.talk) tells(my, T.hello(mine)); else say(T.hello(mine), my); }, asks ? Math.max(500, there - 1500) : there);      // she speaks when her ball has closed; a question is sent a little before
  }
  // gesture control is over (its button, or your word): he says so and how to open Lucy, and goes on talking with you
  let ending = false, stood = 0;
  async function end() {
    if (who !== "robot" || ending || !up) return; ending = true; boot.classList.add("ended"); boot.classList.remove("gest"); if (window.ROBOT_CAMERA) window.ROBOT_CAMERA.off();
    for (let i = 0; i < 80 && (/^(Thinking|Speaking)/.test(stateEl.textContent) || sound.on); i++) await wait(250);      // he finishes what he is saying
    if (who !== "robot" || !up) { ending = false; return; } run++; ear(false); const my = run; answering = true; const text = "Gesture control off. Just like Iron Man has Jarvis, a businessman has Lucy. If you want to try Lucy, say Lucy."; line("ai", text); status(""); await Promise.race([speak(text), wait(16000)]);
    ending = false; if (who !== "robot" || !up) return; window.ROBOT_LUSY.load(); told = true; if (my !== run) return; status(""); if (halted) return; if (!talkingOn) talk(true); listen();      // Stop was pressed: it stays off. Otherwise from here anyone may call her, so the mic is open even if it was off
    const need = setInterval(() => { if (!told || who !== "robot" || !talkingOn) return clearInterval(need); if (tap) tell(); }, 1500);      // Claude's listener may need a tap first: then that is shown
  }
  // Lucy was sent away: black, and the mic waits for her name again
  function sleep() { who = "none"; run++; hush(); boxed(false); log.textContent = ""; history.length = 0; owed = ""; status(""); window.ROBOT_LUSY.hide(); if (talkingOn) listen(); }
  function heard(q) { if (q) { misses = 0; return ask(q); } if (!talkingOn) return; misses++; const my = run; setTimeout(() => talkingOn && my === run && !document.hidden && listen(), Math.min(1500, 200 + (who === "none" ? 0 : misses * 100))); }
  let openEar = () => {}; const answersNow = () => /^(Thinking|Speaking)/.test(stateEl.textContent);
  function wire(d) {
    let ended = 0; const bare = (t) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    // his own voice coming back through the mic: nearly all of its words are the ones he has just said
    const own = (t) => { if (who === "robot" && begins(t) && !/\b(say|follow)\b/i.test(t)) return false; if (told && called(t) === "" && (bare(t).length < 3 || !bare(spoken).join(" ").includes(bare(t).join(" ")))) return false; const w = bare(t), said = new Set(bare(spoken)); return performance.now() - ended < (w.length > 2 ? 4000 : 900) && w.length > 0 && w.filter((x) => said.has(x)).length / w.length > 0.7; };
    const send = () => { if (!hearing) return; let q = words; if (echo && HALT.test(plain(q))) q = ""; hearing = echo = false; words = settled = ""; clearTimeout(quiet); heard(q); };
    const got = (t, pause) => { words = t.trim(); clearTimeout(quiet); if ((who === "none" || told) && called(words) === "") pause = 450; if (words) quiet = setTimeout(send, pause); };
    d.onPartial(({ text }) => { if (!hearing) return; if (echo) { text = yours(text); if (!text || (telling() && !cuts(text))) return; if (telling()) stops(); } else if (text && own(text)) return; got(settled + " " + text, 900); });
    d.onFinal(({ text }) => { if (!hearing) return; if (echo) { text = yours(text); if (!text || (telling() && !cuts(text))) return; if (telling()) stops(); } else if (own(text)) return; settled = (settled + " " + text).trim(); got(settled, 350); });
    openEar = () => { ended = performance.now(); hearing = true; echo = false; words = settled = ""; status("Listening"); };
    d.onState(({ state, reason }) => {
      if (state === "listening") { live = true; tap = false; if (talkingOn && !sound.on && !/^Thinking/.test(stateEl.textContent)) openEar(); else if (!talkingOn && up) shut(); return; }
      if (state !== "idle") return; const was = hearing, q = words; live = hearing = false; clearTimeout(quiet); if (reason === "stopped" || !talkingOn) return;
      if (reason === "viewer_stopped") { halted = true; talk(false); } else if (reason === "unavailable" && hears !== "en") unheard(); else if (was && q) { words = settled = ""; heard(q); } else if (was && !document.hidden) setTimeout(() => talkingOn && !live && !sound.on && !answersNow() && listen(), 400);
    });
  }
  // the language he listens to, where the listener has to be told: any in robot-tongues.js
  let hears = "en"; try { hears = localStorage.getItem("hears") || (/^ta/i.test(navigator.language) ? "ta" : "en"); } catch (_) {}
  function lang(to) { hears = to; langBtn.textContent = to === "ta" ? "தமிழ்" : to.toUpperCase(); if (live && to !== liveIn) shut(); try { if (/^(en|ta)$/.test(to)) localStorage.setItem("hears", to); } catch (_) {} } lang(hears);
  langBtn.addEventListener("click", () => { const go = ["en", "ta", "hi", "te", "ml", "kn"]; lang(go[(go.indexOf(hears) + 1) % go.length]); if (talkingOn && !/^(Thinking|Speaking)/.test(stateEl.textContent)) { ear(false); shut(); setTimeout(() => talkingOn && listen(), 350); } });
  let micNo = false, srNo = false; const records = () => !(who === "none" && SR && !srNo) && caps.gem && !micNo && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  asked.then(() => { langBtn.hidden = records() || !(caps.dict || SR); });
  /* with Gemini: record until you stop talking, then send it */
  let tape = null;
  function stopTape() { const t = tape; tape = null; if (!t) return; clearInterval(t.tick); try { t.node.disconnect(); t.from.disconnect(); } catch (_) {} t.stream.getTracks().forEach((k) => k.stop()); }
  function wav(chunks, rate) {                                      // 16 kHz, one channel, as base64
    const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0)); let at = 0; for (const c of chunks) { all.set(c, at); at += c.length; }
    const step = rate / 16000, n = Math.floor(all.length / step), v = new DataView(new ArrayBuffer(44 + n * 2)), word = (i, s) => [...s].forEach((c, k) => v.setUint8(i + k, c.charCodeAt(0)));
    word(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let s = 0; for (let k = a; k < b; k++) s += all[k] || 0; v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true); }
    let out = ""; const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i += 8192) out += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(out);
  }
  async function record() {
    const my = run; let stream; ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume().catch(() => {});
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (_) { micNo = true; langBtn.hidden = !SR; return talkingOn && my === run ? listen() : undefined; }
    if (!talkingOn || my !== run) return stream.getTracks().forEach((k) => k.stop());
    const from = ac.createMediaStreamSource(stream), node = ac.createScriptProcessor(2048, 1, 1), rate = ac.sampleRate, chunks = [], t0 = performance.now(); let floor = 0.006, spoke = 0, last = 0, first = 0;
    node.onaudioprocess = (e) => {
      const x = new Float32Array(e.inputBuffer.getChannelData(0)), now = performance.now(); let s = 0; for (const v of x) s += v * v; s = Math.sqrt(s / x.length); chunks.push(x);
      if (s > Math.max(0.012, floor * 3)) { spoke += x.length / rate; last = now; first = first || now; } else { floor += (Math.min(s, 0.03) - floor) * 0.05; if (!first && chunks.length > Math.ceil(0.4 * rate / 2048)) chunks.shift(); }      // before you speak only the last moment is kept
    };
    from.connect(node); node.connect(ac.destination); status("Listening");
    tape = { stream, from, node, get busy() { return !!first; }, tick: setInterval(() => {
      const now = performance.now(); if (my !== run || !talkingOn) return stopTape();
      if (first && spoke < 0.15 && now - last > 900) { first = spoke = 0; chunks.length = 0; }      // only a knock
      if (first && (now - last > 600 || now - first > 25000)) { stopTape(); ask("", wav(chunks, rate)); } else if (!first && now - t0 > 9000) { stopTape(); heard(""); }
    }, 60) };
  }
  // Claude's listener may not know a language: then the browser's own is tried
  const dictNo = new Set();
  function unheard() { if (dictNo.has(hears)) return; dictNo.add(hears); if (SR && talkingOn) return listen(); lang("en"); talk(false); status("I can't hear that language here. Please speak English"); }
  // Claude's listener was closed and opens again only with a touch: until then the browser's own listens, where this page already has the mic
  let busyMic = 0, bySR = false, srOut = false, srOk = false; const browser = () => { const p = document.permissionsPolicy || document.featurePolicy; try { return !!SR && !srOut && (srOk || (!!p && p.allowsFeature("microphone"))); } catch (_) { return false; } };
  function listen() {
    hush(); run++; ear(false); if (records()) return record();
    if (caps.dict && !dictNo.has(hears) && !(bySR && !live)) { if (live) return openEar(); const my = run; liveIn = hears; caps.dict.start({ language: hears }).catch((e) => { if (hears !== "en" && e && e.code === "unavailable") return unheard(); if (my !== run && e && e.code === "stopped") return; if (e && e.code === "not_granted") { caps.dict = null; none("The mic is not allowed"); } else if (e && e.code === "unavailable") { caps.dict = null; listen(); } else if (talkingOn && my === run && browser()) { bySR = true; listen(); } else if (talkingOn) { tap = true; status("Tap anywhere, then speak"); } }); return; }
    if (!SR) return none("The mic doesn't work here. Open me in Chrome");
    const r = rec = new SR(); let final = "", bad = false; const alive = () => { clearTimeout(watch); watch = setTimeout(() => { if (rec !== r) return; rec = null; try { r.abort(); } catch (_) {} heard(""); }, 15000); }; alive(); r.lang = T.tag(hears); r.interimResults = true;
    r.onstart = () => { alive(); busyMic = 0; status("Listening"); }; r.onresult = (e) => { alive(); let now = ""; for (let i = e.resultIndex; i < e.results.length; i++) e.results[i].isFinal ? final += e.results[i][0].transcript + " " : now += e.results[i][0].transcript; partly = (final + now).trim(); if (who !== "none" && partly) { const said = partly; clearTimeout(quiet); quiet = setTimeout(() => { if (rec === r && partly === said) { ear(false); heard(said); } }, now ? 1000 : 350); } if ((who === "none" || told) && called(partly) === "") { const said = partly; clearTimeout(quiet); quiet = setTimeout(() => { if (rec === r && partly === said) { ear(false); heard(said); } }, 450); } };
    r.onerror = (e) => { if (e.error === "network" && caps.gem) srNo = true; if (e.error === "audio-capture" && rec === r && busyMic++ < 4) { clearTimeout(watch); rec = null; const my = run; setTimeout(() => talkingOn && my === run && !document.hidden && listen(), 700); return; }      /* another listener or the camera has only just let go of the mic */ if (/not-allowed|service-not-allowed|audio-capture/.test(e.error) && rec === r) { bad = true; rec = null; if (bySR && caps.dict) { bySR = false; srOut = true; tap = true; return status("Tap anywhere, then speak"); } none("The mic doesn't work here. Open me in Chrome"); } };
    r.onend = () => { if (rec !== r || bad) return; clearTimeout(watch); rec = null; partly = ""; heard(final.trim()); };
    try { r.start(); } catch (_) { none("The mic doesn't work here"); }
  }
  // the mic is off while he hangs. It comes on by itself when he jumps: the swipe that cuts his last wire opens Claude's listener (it needs a touch), so that it is there when he stands. What it hears before that is dropped
  // The browser's own listener needs no touch, so it can go on when Claude's was closed; but this page must have the mic for it. That is asked when the page opens (allowing it loads the page again); if a touch is needed for the question, at the first one
  let askedNow = false; function askMic(load) {
    try { const n = +localStorage.getItem("micAsk2") || 0; if (!SR || browser() || askedNow || n > 5) return false; askedNow = true; localStorage.setItem("micAsk2", n + 1); } catch (_) { return false; }
    let r; const t0 = performance.now(), done = () => clearTimeout(late), late = setTimeout(done, 30000);
    try { r = new SR(); r.onstart = () => { srOk = true; try { localStorage.setItem("micAsk2", 0); } catch (_) {} try { r.abort(); } catch (_) {} done(); }; r.onend = done; r.onerror = () => { if (load && performance.now() - t0 < 500) askedNow = false; done(); }; r.start(); } catch (_) { if (load) askedNow = false; done(); } return true;
  }
  asked.then(() => { if (caps.dict && window.ROBOT_ONLY) askMic(true); });
  let opening = false, halted = false; const jumps = () => !!window.ROBOT3D && !!window.ROBOT3D.wiresLeft && window.ROBOT3D.wiresLeft() <= 0;
  const early = () => { if (up || live || opening || talkingOn || !caps.dict || who !== "robot" || dictNo.has(hears)) return; if (!jumps()) return void askMic(); opening = true; liveIn = hears; Promise.resolve(caps.dict.start({ language: hears })).catch(() => {}).then(() => { opening = false; }); };
  let from = null; addEventListener("pointerdown", (e) => { from = [e.clientX, e.clientY]; }, true); for (const k of ["click", "keydown"]) addEventListener(k, early, true);
  addEventListener("pointerup", (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14) early(); }, true);      // a swipe over a wire is not followed by a click
  addEventListener("touchend", () => { if (jumps()) early(); }, true);
  // any touch or swipe gives the mic back to Claude's listener
  addEventListener("pointerup", (e) => { if (!talkingOn || !up || live || !(tap || bySR) || answersNow() || partly || (e.target.closest && e.target.closest(".talk"))) return; tap = bySR = false; listen(); }, true);
  // Claude's listener opens only on a click: the next one, wherever it is
  document.addEventListener("visibilitychange", () => { if (telling() && playing) { if (document.hidden) playing.pause(); else playing.play().catch(() => {}); return; } if (!talkingOn || !up || answersNow()) return; if (document.hidden) ear(false); else setTimeout(() => talkingOn && !document.hidden && !answersNow() && listen(), 500); });
  addEventListener("click", (e) => { if (telling() && !(e.target.closest && e.target.closest(".talk, .soft"))) { tale = 0; tap = false; echo = false; if (!talkingOn) talk(true); return listen(); } if (who !== "robot" && !talkingOn && !(e.target.closest && e.target.closest(".talk"))) { tap = false; talk(true); return listen(); } if (!tap) return; tap = false; if (talkingOn && !(e.target.closest && e.target.closest(".talk"))) listen(); }, true);
  mic.addEventListener("click", () => { tell(); answering = true; if (talkingOn && !/^Tap/.test(stateEl.textContent)) { run++; hush(); return talk(false); } talk(true); listen(); });
  input.addEventListener("input", (e) => { if (e.isTrusted && talkingOn) talk(false); });
  form.addEventListener("submit", (e) => { e.preventDefault(); tell(); ask(input.value); });

  const taken = () => talkingOn || hearing || !!input.value || /^(Thinking|Listening)/.test(stateEl.textContent) || (sound.on && /^Speaking/.test(stateEl.textContent));
  return {
    level,
    // a few words of his own while he flies; never over an answer or while you speak
    react(text) {
      if (who !== "robot") return;
      if (up && talkingOn && (!caps.dict || (live && !words && (line1(text) || canSpeak(text)))) && /^Listening/.test(stateEl.textContent) && !partly && !input.value && !(tape && tape.busy)) { const my = ++run; ear(false); answering = false; speak(text, true).catch(() => {}).then(() => { if (my === run && talkingOn) listen(); }); return; }      // the mic is open but you are silent: it closes for these words, so that he does not hear himself
      if (up && !taken()) { answering = false; speak(text, true).catch(() => {}); } },
    // he has got up: the round mic comes, he says "Open gesture control" and then opens it himself
    stand() { if (up) return; up = true; setTimeout(() => window.ROBOT_LUSY.load(), 5000); boot.classList.add("talks"); talk(true); if (!window.ROBOT_ONLY || !window.ROBOT_CAMERA) return void say("Hi! What would you like to talk about?");
      const mine = ++stood, go = () => { if (mine !== stood || !up || who !== "robot" || /\b(gest|ended)\b/.test(boot.className)) return; boot.classList.add("gest"); window.ROBOT_CAMERA.again(); window.ROBOT_CAMERA.open(); };
      say("Open gesture control.", ++run, undefined, go); setTimeout(go, 9000); },
    // gesture control is over; who is here; what they are doing now, and why they cannot
    end, sleep,
    // a tab was touched: she explains it
    present(a) { if (who !== "lusy") return; const my = ++run, text = SOFT.speech(a, own); ear(false); hush(); history.push([`(touched the tab ${SOFT.all[a.n].name})`, text]); if (history.length > 6) history.shift(); say(text, my); },
    get who() { return who; }, get now() { return form.dataset.now || ""; }, get tells() { return telling(); }, get trouble() { const s = stateEl.textContent; return /^(Tap|Click)|\bmic\b|voice/i.test(s) ? s : ""; },
    rest() { stood++; halted = telt = false; up = ending = told = bySR = false; who = "robot"; boot.classList.remove("ended", "gest"); look = "armour"; window.ROBOT_LUSY.hide(true); run++; hush(); talk(false); boxed(false); boot.classList.remove("talks", "talked"); log.textContent = ""; history.length = 0; status(""); },
    change(to) { if (who === "lusy") return; look = to; if (up && who === "robot" && !ending) { ear(false); say(LOOKS[look].hello); } },
  };
})();
