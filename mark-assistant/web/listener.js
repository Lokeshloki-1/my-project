// Speech to text, first half: hears when you start and stop talking, and cuts out that recording.
// Gemini turns the recording into words, so English, Tamil and a mix all work without switching.
const RATE = 16000, FRAME = 512;
const frames = (ms) => Math.ceil(ms / 1000 * RATE / FRAME);
const START = frames(160), START_OVER_VOICE = frames(320), SETTLE = frames(600), END = frames(700), LEAD_IN = frames(400), LONGEST = frames(30000);

export class SpeechDetector {
  sensitivity = 1;
  speaking = false;       // someone is talking now
  overVoice = false;      // the assistant is talking, so its own sound may reach the microphone
  #noise = 0.004; #settling = 0; #loud = 0; #quiet = 0; #kept = [];

  // The assistant's voice just started: spend a moment learning how loud it is at the microphone
  settle() { this.#settling = SETTLE; }

  // Takes one block of sound. Returns "start", "end" (then read .take()) or nothing.
  push(block) {
    let sum = 0;
    for (const s of block) sum += s * s;
    const level = Math.sqrt(sum / block.length);
    const limit = Math.max(0.01, this.#noise * (this.overVoice ? 2.5 : 3)) / this.sensitivity;
    const settling = this.overVoice && this.#settling > 0 && this.#settling--;
    const loud = !settling && level > limit;
    // follow the room quickly when quiet, and slowly when loud, so a fan is not taken for speech for ever
    this.#noise += (level - this.#noise) * (settling ? 0.15 : loud ? 0.002 : 0.05);
    this.level = level;
    this.#kept.push(block);

    if (!this.speaking) {
      this.#loud = loud ? this.#loud + 1 : Math.max(0, this.#loud - 1);
      const needed = this.overVoice ? START_OVER_VOICE : START;
      if (this.#loud < needed) { if (this.#kept.length > LEAD_IN + needed) this.#kept.shift(); return; }
      this.speaking = true;
      this.#quiet = 0;
      return "start";
    }
    this.#quiet = loud ? 0 : this.#quiet + 1;
    if (this.#quiet < END && this.#kept.length < LONGEST) return;
    this.speaking = false;
    this.#loud = 0;
    return "end";
  }

  reset() { this.speaking = false; this.#loud = 0; this.take(); }
  take() { const all = this.#kept; this.#kept = []; return all; }
}

export function toWavBase64(blocks) {
  const bytes = new Uint8Array(44 + blocks.length * FRAME * 2), v = new DataView(bytes.buffer);
  const word = (at, s) => [...s].forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
  word(0, "RIFF"); v.setUint32(4, bytes.length - 8, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, bytes.length - 44, true);
  let at = 44;
  for (const block of blocks) for (const s of block) { v.setInt16(at, Math.max(-1, Math.min(1, s)) * 32767, true); at += 2; }
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

const PROBLEMS = {
  NotAllowedError: "The microphone is blocked. Click the icon left of the address bar, allow the microphone, and try again. Also check Windows Settings > Privacy > Microphone.",
  NotFoundError: "No microphone was found. Plug one in and try again.",
  NotReadableError: "Another program is using the microphone. Close it and try again.",
};

export class Listener {
  detector = new SpeechDetector();
  muted = false;
  #stream; #context;

  constructor({ onStart, onSpeech, onLost }) { Object.assign(this, { onStart, onSpeech, onLost }); }
  get on() { return !!this.#context; }
  get level() { return this.on ? this.detector.level || 0 : 0; }

  async start() {
    let stream, context;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      context = new AudioContext({ sampleRate: RATE });
      await context.audioWorklet.addModule("mic-worklet.js");
      const node = new AudioWorkletNode(context, "mic", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
      node.port.onmessage = ({ data }) => this.#hear(data);
      context.createMediaStreamSource(stream).connect(node);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      context?.close();
      throw new Error(PROBLEMS[e.name] || "The microphone could not start. Use Google Chrome or Microsoft Edge, and try again.");
    }
    stream.getAudioTracks()[0].onended = () => { this.stop(); this.onLost(); };
    [this.#stream, this.#context] = [stream, context];
  }

  stop() {
    this.#stream?.getTracks().forEach((t) => t.stop());
    this.#context?.close();
    this.#stream = this.#context = undefined;
    this.detector.reset();
  }

  #hear(block) {
    if (!this.on) return;
    if (this.muted) return this.detector.reset();
    const event = this.detector.push(block);
    if (event === "start") this.onStart();
    if (event === "end") this.onSpeech(toWavBase64(this.detector.take()));
  }
}
