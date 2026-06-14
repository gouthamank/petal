import { createRNNWasmModule } from '@jitsi/rnnoise-wasm';
// esbuild inlines this as a Uint8Array at bundle time — no runtime fetch needed
import wasmBinary from '@jitsi/rnnoise-wasm/dist/rnnoise.wasm';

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

    this.port.onmessage = (e) => {
      if (e.data?.type === 'destroy') this._destroy();
    };

    this._init();
  }

  async _init() {
    // Bypass Emscripten's environment-detection fetch logic entirely.
    // AudioWorkletGlobalScope has neither `window` nor `importScripts`, so
    // Emscripten can't tell it's a valid fetch environment and falls through to
    // the throw. instantiateWasm gives us the import object directly so we
    // can call WebAssembly.instantiate ourselves with the build-time binary.
    const m = await createRNNWasmModule({
      instantiateWasm(imports, successCallback) {
        WebAssembly.instantiate(wasmBinary, imports)
          .then(({ instance, module }) => successCallback(instance, module));
        return {};
      },
    });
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
