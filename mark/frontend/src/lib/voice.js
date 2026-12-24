import { request, upload } from './api'

const clamp = (v) => Math.max(0, Math.min(1, v))

// --- Speaking ---------------------------------------------------------------

/** Plays Mark's voice as it streams in. */
export class Speaker {
  constructor(onChange, onError) {
    this.onChange = onChange
    this.onError = onError
    this.queue = []
    this.sources = new Set()
    this.run = 0
    this.speaking = false
  }

  /** Call from a click or key press, so the browser allows sound. */
  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: 24000 })
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.analyser.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
  }

  say(text) {
    const clean = text
      .replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, ' ')
      .replace(/[*_#`>|]/g, '').replace(/\s+/g, ' ').trim()
    if (!/[\p{L}\p{N}]/u.test(clean)) return
    this.queue.push(clean.slice(0, 4000))
    if (!this.speaking) this.#drain()
  }

  stop() {
    this.run++
    this.queue = []
    this.abort?.abort()
    for (const s of this.sources) s.stop()
    this.sources.clear()
    this.#set(false)
  }

  #set(value) {
    if (this.speaking !== value) {
      this.speaking = value
      this.onChange(value)
    }
  }

  async #drain() {
    const run = this.run
    this.unlock()
    this.#set(true)
    let at = 0
    try {
      while (this.queue.length && run === this.run) {
        this.abort = new AbortController()
        const res = await request('/voice/speak', { method: 'POST', body: { text: this.queue.shift() }, signal: this.abort.signal, raw: true })
        const reader = res.body.getReader()
        let rest = new Uint8Array(0)
        for (;;) {
          const { done, value } = await reader.read()
          if (done || run !== this.run) break
          const bytes = new Uint8Array(rest.length + value.length)
          bytes.set(rest)
          bytes.set(value, rest.length)
          const even = bytes.length & ~1
          rest = bytes.slice(even)
          if (!even) continue
          const samples = Float32Array.from(new Int16Array(bytes.slice(0, even).buffer), (v) => v / 32768)
          const buffer = this.ctx.createBuffer(1, samples.length, 24000)
          buffer.copyToChannel(samples, 0)
          const source = this.ctx.createBufferSource()
          source.buffer = buffer
          source.connect(this.analyser)
          at = Math.max(at, this.ctx.currentTime + 0.05)
          source.start(at)
          at += buffer.duration
          this.sources.add(source)
          source.onended = () => this.sources.delete(source)
        }
      }
      while (run === this.run && this.ctx.currentTime < at) await new Promise((r) => setTimeout(r, 60))
      if (run === this.run && this.queue.length) return this.#drain()
    } catch (e) {
      if (e.name !== 'AbortError' && run === this.run) {
        this.queue = []
        this.onError(`I can't speak right now: ${e.message}`)
      }
    }
    if (run === this.run) this.#set(false)
  }
}

// --- Listening --------------------------------------------------------------

function toWav(blocks, rate) {
  const step = Math.max(1, Math.floor(rate / 16000)) // 48 kHz -> 16 kHz is plenty for speech
  const all = new Float32Array(blocks.length * 1024)
  blocks.forEach((b, i) => all.set(b, i * 1024))
  const count = Math.floor(all.length / step)
  const view = new DataView(new ArrayBuffer(44 + count * 2))
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  const outRate = Math.round(rate / step)
  text(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, outRate, true); view.setUint32(28, outRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, count * 2, true)
  for (let i = 0; i < count; i++) {
    let sum = 0
    for (let k = 0; k < step; k++) sum += all[i * step + k]
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / step)) * 32767, true)
  }
  return new Blob([view.buffer], { type: 'audio/wav' })
}

/** Watches the microphone and hands over each spoken sentence as a WAV file. */
export class Listener {
  constructor({ isSpeaking, onSpeechStart, onUtterance }) {
    Object.assign(this, { isSpeaking, onSpeechStart, onUtterance })
    this.on = false
  }

  async start() {
    if (this.on) return
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('The microphone needs a secure (https) page.')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch (e) {
      throw new Error(e.name === 'NotFoundError' ? 'No microphone was found.' : 'Microphone access was not allowed. You can change this in the browser’s site settings.', { cause: e })
    }
    this.on = true
    this.ctx = new AudioContext()
    await this.ctx.audioWorklet.addModule('/mic-worklet.js')
    if (!this.on) return // stopped while starting
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 256
    const node = new AudioWorkletNode(this.ctx, 'mic')
    const source = this.ctx.createMediaStreamSource(this.stream)
    source.connect(this.analyser)
    source.connect(node)
    this.floor = 0.005
    this.#reset()
    node.port.onmessage = (e) => this.#block(e.data)
  }

  stop() {
    this.on = false
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.ctx?.state !== 'closed') this.ctx?.close()
    this.analyser = null
  }

  /** Send what was heard so far without waiting for a pause. */
  finish() {
    if (this.talking) this.#end()
  }

  #reset() {
    this.before = []
    this.blocks = []
    this.talking = false
    this.loud = 0
    this.quiet = 0
  }

  #block(samples) {
    if (!this.on) return
    const ms = (samples.length / this.ctx.sampleRate) * 1000
    const level = Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length)
    const speaking = this.isSpeaking()
    const threshold = Math.max(0.012, this.floor * 3) * (speaking ? 2.5 : 1) // be stricter while Mark talks, in case of echo
    const loud = level > threshold
    if (!this.talking) {
      if (!loud) this.floor = this.floor * 0.97 + level * 0.03
      this.before.push(samples)
      if (this.before.length * ms > 600) this.before.shift()
      this.loud = loud ? this.loud + ms : Math.max(0, this.loud - ms)
      if (this.loud > (speaking ? 350 : 180)) {
        this.talking = true
        this.overSpeech = speaking
        this.blocks = this.before
        this.voiced = this.loud
        this.quiet = 0
        this.onSpeechStart()
      }
      return
    }
    this.blocks.push(samples)
    this.quiet = loud ? 0 : this.quiet + ms
    if (loud) this.voiced += ms
    if (this.quiet > 900 || this.blocks.length * ms > 30000) this.#end()
  }

  #end() {
    const { blocks, voiced, overSpeech } = this
    this.#reset()
    this.onUtterance(voiced > 250 ? toWav(blocks, this.ctx.sampleRate) : null, overSpeech)
  }
}

export const transcribe = async (wav) => (await upload('/voice/transcribe', wav, 'speech.wav')).text

// --- Pictures of sound ------------------------------------------------------

/** `count` bar heights from 0 to 1 for a waveform. */
export function bars(analyser, count) {
  if (!analyser) return new Array(count).fill(0)
  const data = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteFrequencyData(data)
  const used = Math.floor(data.length * 0.6)
  return Array.from({ length: count }, (_, i) => clamp(data[Math.floor((i / count) * used)] / 220))
}

export function loudness(analyser) {
  if (!analyser) return 0
  const data = new Uint8Array(analyser.fftSize)
  analyser.getByteTimeDomainData(data)
  return clamp(Math.sqrt(data.reduce((s, v) => s + ((v - 128) / 128) ** 2, 0) / data.length) * 4)
}

// --- Words ------------------------------------------------------------------

const END = String.raw`(?=$|[\s,.!?।])`
const WAKE = new RegExp(String.raw`^\W*(?:hey|hei|hay|hi|hello|ok|okay|ஹேய்|ஹே|ஏய்|ஹாய்|ஹலோ)[\s,.!]*(?:mark|marc|maark|மார்க்|மார்க)${END}[\s,.!?]*`, 'iu')
const only = (words) => new RegExp(String.raw`^[\s"']*(?:${words})[\s,.!"']*$`, 'iu')
const YES = only('yes|yeah|yep|ok|okay|sure|approve|approved|confirm|go ahead|do it|send it|yes,? (?:please|send it|do it)|ஆமா|ஆமாம்|ஆம்|சரி|ஓகே|aama|aamaa|aamam|seri|sari|ok seri')
const NO = only('no|nope|don.?t|do not|cancel|stop|decline|வேண்டாம்|வேணாம்|இல்லை|இல்ல|நிறுத்து|venda|vendam|venaam|illa|illai')
const STOP = only('stop|cancel|quiet|be quiet|enough|shut up|நிறுத்து|போதும்|niruthu|pothum|podhum')

/** What was said after "Hey Mark", or null if that wasn't said. */
export const afterWake = (text) => (WAKE.test(text) ? text.replace(WAKE, '').trim() : null)
export const isYes = (text) => YES.test(text)
export const isNo = (text) => NO.test(text)
export const isStop = (text) => STOP.test(text)
