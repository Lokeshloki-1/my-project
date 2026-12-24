// Passes raw microphone samples to the page in blocks. Runs on the audio thread, so it also works in a background tab.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block = new Float32Array(1024)
    this.used = 0
  }
  process([input]) {
    const samples = input[0]
    if (samples) {
      this.block.set(samples, this.used)
      this.used += samples.length
      if (this.used >= this.block.length) {
        this.port.postMessage(this.block.slice())
        this.used = 0
      }
    }
    return true
  }
}
registerProcessor('mic', Mic)
