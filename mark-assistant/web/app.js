import { Listener } from "./listener.js";
import { Speaker, voicesFor } from "./speaker.js";
import { drawCore } from "./core.js";

const $ = (id) => document.getElementById(id);
const stored = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(key)) ?? otherwise; } catch { return otherwise; } };
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

const settings = { name: "Mark", engine: "auto", en: "", ta: "", rate: 1, volume: 1, sensitivity: 1, barge: true, ...stored("mark-settings", {}) };
let turns = stored("turns", []); // [{said, replied, action}], newest last

// ---------- talking to the Python service ----------
async function post(path, body, signal) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal })
    .catch((e) => { throw signal?.aborted ? e : new Error("The Mark service is not running. Start start.bat again."); });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || "Something went wrong. Please try again.");
  return res;
}

// ---------- what is happening now ----------
let waiting = 0, saying = false, asked = 0, shown = 0;
const listener = new Listener({
  onStart() { if (saying) speaker.stop(); render(); },
  onSpeech(audio) { ask({ audio }); },
  onLost() { showError("The microphone was disconnected."); render(); },
});
const speaker = new Speaker(settings, async (text, signal) => (await post("/api/speak", { text }, signal)).blob(),
  () => listener.detector.settle());

const LABELS = {
  idle: ["Ready", "Press the microphone and speak in English or Tamil."],
  listening: ["Listening", "Speak in English or Tamil. Your words are sent when you pause."],
  hearing: ["Hearing you", "Pause when you are done."],
  thinking: ["Thinking", "Waiting for Gemini."],
  speaking: ["Speaking", "Give a new command to interrupt, or press Esc."],
};
function render() {
  const state = listener.detector.speaking ? "hearing" : saying ? "speaking" : waiting ? "thinking" : listener.on ? "listening" : "idle";
  listener.detector.overVoice = !!saying;
  listener.muted = !!saying && !settings.barge; // with interrupting switched off, do not listen while talking
  if (document.body.dataset.state !== state) {
    document.body.dataset.state = state;
    [$("state").textContent, $("hint").textContent] = LABELS[state];
  }
  $("mic").textContent = listener.on ? "Stop listening" : "Start listening";
  for (const id of ["mic", "chat-mic"]) $(id).setAttribute("aria-pressed", listener.on);
  $("stop").hidden = !saying;
}
function showError(message) { $("error").textContent = message; $("error").hidden = !message; }

async function say(text) {
  showError("");
  const mine = (saying = {});
  render();
  try { await speaker.say(text); } catch (e) { showError(e.message); }
  if (saying === mine) { saying = false; render(); }
}

async function ask(input) {
  const id = ++asked;
  waiting++;
  showError("");
  if (input.text) speaker.stop();
  render();
  try {
    const history = turns.slice(-12).map(({ said, replied }) => ({ said: said.slice(0, 4000), replied: replied.slice(0, 8000) }));
    const out = await (await post("/api/ask", { ...input, history, name: settings.name })).json();
    if (!out.heard) return; // only noise
    turns = [...turns, { said: out.heard, replied: out.reply, action: out.action }].slice(-100);
    store("turns", turns);
    addTurn(turns.at(-1));
    if (id > shown) { shown = id; say(out.reply); } // an older answer that comes late is shown, not spoken
  } catch (e) {
    showError(e.message);
    if (input.text && !$("text").value) $("text").value = input.text;
  } finally {
    waiting--;
    render();
  }
}

// ---------- conversation ----------
const COMMANDS = {
  open_app: "Open app", close_app: "Close app", open_website: "Open website", search_google: "Search Google", scroll_up: "Scroll up",
  scroll_down: "Scroll down", type_text: "Type text", switch_tab: "Switch tab", screenshot: "Take a screenshot",
};
function addTurn({ said, replied, action }) {
  const line = (kind, ...content) => { const li = document.createElement("li"); li.className = kind; li.append(...content); $("log").append(li); };
  line("you", said);
  const play = document.createElement("button");
  play.type = "button"; play.className = "play"; play.textContent = "Play";
  play.onclick = () => say(replied);
  line("them", replied, play);
  if (COMMANDS[action?.name]) {
    const what = document.createElement("b");
    what.textContent = [COMMANDS[action.name], action.target].filter(Boolean).join(": ");
    line("command", "Command understood, not run: ", what);
  }
  $("log").scrollTop = $("log").scrollHeight;
}

$("form").onsubmit = (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  $("text").value = "";
  ask({ text });
};
$("clear").onclick = () => { turns = []; store("turns", turns); $("log").replaceChildren(); speaker.stop(); };
$("stop").onclick = () => speaker.stop();
addEventListener("keydown", (e) => { if (e.key === "Escape") speaker.stop(); });

$("mic").onclick = $("chat-mic").onclick = async () => {
  showError("");
  if (listener.on) listener.stop();
  else {
    $("mic").disabled = $("chat-mic").disabled = true;
    try { await listener.start(); } catch (e) { showError(e.message); }
    $("mic").disabled = $("chat-mic").disabled = false;
  }
  render();
};

// ---------- settings ----------
function applySettings() {
  $("name").textContent = document.title = settings.name;
  listener.detector.sensitivity = settings.sensitivity;
  for (const key of ["rate", "volume", "sensitivity"]) $(`out-${key}`).textContent = `${Math.round(settings[key] * 100)}%`;
}
function fillVoices() {
  for (const lang of ["en", "ta"]) {
    const voices = voicesFor(lang);
    $(`set-${lang}`).replaceChildren(
      new Option(voices.length ? "Automatic" : "None on this computer", ""),
      ...voices.map((v) => new Option(v.name, v.voiceURI)),
    );
    $(`set-${lang}`).value = voices.some((v) => v.voiceURI === settings[lang]) ? settings[lang] : "";
  }
}
for (const key of ["name", "engine", "en", "ta", "rate", "volume", "sensitivity", "barge"]) {
  const field = $(`set-${key}`);
  if (field.type === "checkbox") field.checked = settings[key]; else field.value = settings[key];
  field.addEventListener("input", () => {
    settings[key] = field.type === "checkbox" ? field.checked : field.type === "range" ? +field.value : field.value;
    // letters (Tamil too), numbers, spaces and . ' - are what the service accepts
    if (key === "name") settings.name = field.value.replace(/[^\p{L}\p{M}\p{N}_ .'-]/gu, "").trim() || "Mark";
    store("mark-settings", settings);
    applySettings();
  });
}
$("open-settings").onclick = () => { $("set-name").value = settings.name; $("settings").showModal(); };
$("test-en").onclick = () => say(`Hello, I am ${settings.name}.`);
$("test-ta").onclick = () => say("வணக்கம், நான் உங்கள் உதவியாளர்.");
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = fillVoices;

fillVoices();
applySettings();
turns.forEach(addTurn);
render();
drawCore($("core"), () => document.body.dataset.state, () => listener.level);
fetch("/api/status").then((r) => r.json())
  .then((s) => { if (!s.has_key) showError("No Gemini API key yet. Put it in the .env file in the mark-assistant folder, then restart Mark."); })
  .catch(() => showError("The Mark service is not running. Start start.bat again."));
