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

    // fetch is not available in AudioWorkletGlobalScope; main thread fetches
    // the WASM binary and sends it here via port before audio processing starts.
    this.port.onmessage = (e) => {
      if (e.data.type === 'init') this._init(e.data.wasmBinary);
      else if (e.data.type === 'destroy') this._destroy();
    };
  }

  async _init(wasmBinary) {
    const m = await createRNNWasmModule({ wasmBinary: new Uint8Array(wasmBinary) });
    this._state = m._rnnoise_create(0);
    this._inputPtr = m._malloc(FRAME_SIZE * 4);
    this._outputPtr = m._malloc(FRAME_SIZE * 4);
    this._module = m;
  }

  _destroy() {
    if (!this._module) return;
    this._module._rnnoise_destroy(this._state);
    this._module._free(this._inputPtr);
    this._module._free(this._outputPtr);
    this._module = null;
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
