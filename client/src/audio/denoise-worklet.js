import { createRNNWasmModule } from '@jitsi/rnnoise-wasm';

const FRAME_SIZE = 480; // RNNoise processes 10 ms at 48 kHz

class DenoiseProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._module = null;
    this._state = 0;
    this._inputPtr = 0;
    this._outputPtr = 0;
    this._inBuf = [];
    this._outBuf = [];
    this._init();
  }

  async _init() {
    const m = await createRNNWasmModule({ locateFile: () => '/rnnoise.wasm' });
    this._state = m._rnnoise_create(0);
    this._inputPtr = m._malloc(FRAME_SIZE * 4);
    this._outputPtr = m._malloc(FRAME_SIZE * 4);
    this._module = m;

    this.port.onmessage = (e) => {
      if (e.data === 'destroy') {
        m._rnnoise_destroy(this._state);
        m._free(this._inputPtr);
        m._free(this._outputPtr);
        this._module = null;
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input || !output) return true;

    if (!this._module) {
      output.set(input);
      return true;
    }

    for (let i = 0; i < input.length; i++) this._inBuf.push(input[i]);

    while (this._inBuf.length >= FRAME_SIZE) {
      const frame = this._inBuf.splice(0, FRAME_SIZE);
      this._module.HEAPF32.set(frame, this._inputPtr >> 2);
      this._module._rnnoise_process_frame(this._state, this._outputPtr, this._inputPtr);
      const denoised = this._module.HEAPF32.subarray(
        this._outputPtr >> 2,
        (this._outputPtr >> 2) + FRAME_SIZE,
      );
      for (const s of denoised) this._outBuf.push(s);
    }

    for (let i = 0; i < output.length; i++) {
      output[i] = this._outBuf.length > 0 ? this._outBuf.shift() : 0;
    }

    return true;
  }
}

registerProcessor('denoise-processor', DenoiseProcessor);
