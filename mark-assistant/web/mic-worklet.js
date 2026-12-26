// Hands the page the microphone's sound in blocks of 512 samples (32 ms at 16 kHz)
registerProcessor("mic", class extends AudioWorkletProcessor {
  block = new Float32Array(512);
  at = 0;
  process([[samples]]) {
    if (samples) for (const s of samples) {
      this.block[this.at++] = s;
      if (this.at === 512) { this.port.postMessage(this.block); this.at = 0; }
    }
    return true;
  }
});
