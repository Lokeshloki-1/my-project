// Text to speech: this computer's voices, or Gemini's voice when there is none for the language.
const synth = globalThis.speechSynthesis;
const TAMIL = /[\u0B80-\u0BFF]/;
export const languageOf = (text) => (TAMIL.test(text) ? "ta" : "en");
export const voicesFor = (lang) => (synth?.getVoices() || []).filter((v) => v.lang.toLowerCase().startsWith(lang));

// Browsers cut off long speech, so it is said in pieces that end at a sentence, or at least at a word
export function pieces(text, longest) {
  const out = [];
  let rest = text.trim();
  while (rest.length > longest) {
    const part = rest.slice(0, longest);
    const sentence = Math.max(...[". ", "? ", "! ", "\n"].map((end) => part.lastIndexOf(end))) + 1;
    const cut = sentence || part.lastIndexOf(" ") || longest;
    const at = cut > 0 ? cut : longest;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export class Speaker {
  // onSound is called each time the voice really starts to sound
  constructor(settings, fetchSpeech, onSound) { Object.assign(this, { settings, fetchSpeech, onSound }); }

  // Resolves when everything is said, or at once when stop() or a newer say() interrupts.
  async say(text) {
    this.stop();
    const mine = (this.current = new AbortController()), { signal } = mine;
    try {
      const lang = languageOf(text), voices = voicesFor(lang);
      const { engine } = this.settings;
      if (engine === "device" && !voices.length) {
        throw new Error(`This computer has no ${lang === "ta" ? "Tamil" : "English"} voice. Choose the automatic or Gemini voice in Settings.`);
      }
      let left = [text];
      if (engine !== "gemini" && voices.length) {
        const voice = voices.find((v) => v.voiceURI === this.settings[lang]) || voices.find((v) => v.default) || voices[0];
        left = pieces(text, 200);
        try {
          for (; left.length; left.shift()) await this.#device(left[0], voice, signal);
        } catch (e) {
          if (engine === "device") throw e; // otherwise Gemini says what is left
        }
      }
      for (const part of pieces(left.join(" "), 1400)) await this.#play(await this.fetchSpeech(part, signal), signal);
    } catch (e) {
      if (!signal.aborted) throw e;
    } finally {
      if (this.current === mine) this.current = undefined;
    }
  }

  stop() { this.current?.abort(); this.current = undefined; }

  #device(text, voice, signal) {
    return new Promise((done, fail) => {
      if (signal.aborted) return done();
      const u = (this.utterance = new SpeechSynthesisUtterance(text)); // kept, or Chrome may drop it before it ends
      Object.assign(u, { voice, lang: voice.lang, rate: this.settings.rate, volume: this.settings.volume });
      const silent = setTimeout(() => { synth.cancel(); fail(new Error("The computer's voice did not start. Choose another voice in Settings.")); }, 4000);
      u.onstart = () => { clearTimeout(silent); this.onSound(); };
      u.onend = () => { clearTimeout(silent); done(); };
      u.onerror = (e) => (clearTimeout(silent), signal.aborted ? done() : fail(new Error(`The computer's voice stopped (${e.error}).`)));
      signal.addEventListener("abort", () => { clearTimeout(silent); synth.cancel(); done(); }, { once: true });
      synth.speak(u);
    });
  }

  #play(blob, signal) {
    return new Promise((done, fail) => {
      if (signal.aborted) return done();
      const url = URL.createObjectURL(blob), audio = new Audio(url);
      const end = (then, value) => { URL.revokeObjectURL(url); then(value); };
      audio.volume = this.settings.volume;
      audio.playbackRate = this.settings.rate;
      audio.onplaying = this.onSound;
      audio.onended = () => end(done);
      signal.addEventListener("abort", () => { audio.pause(); end(done); }, { once: true });
      audio.play().catch(() => end(signal.aborted ? done : fail, new Error("The browser could not play the voice.")));
    });
  }
}
