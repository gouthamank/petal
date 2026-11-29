import wasmBinary from '@jitsi/rnnoise-wasm/dist/rnnoise.wasm';

const FRAME_SIZE = 480; // RNNoise processes 10 ms at 48 kHz

// Instantiate the WASM directly, bypassing the Emscripten JS wrapper entirely.
// The module only needs two imports (memcpy_big and resize_heap); we provide them
// as closures over `memory` and `HEAPU8`, which are set immediately after instantiation.
async function loadRNNoise() {
  let memory, HEAPU8;

  const { instance } = await WebAssembly.instantiate(wasmBinary, {
    a: {
      b: (dest, src, num) => HEAPU8.copyWithin(dest, src, src + num),
      a: (requestedSize) => {
        requestedSize >>>= 0;
        if (requestedSize > 2147483648) return false;
        const alignUp = (x, m) => x + (m - x % m) % m;
        for (let c = 1; c <= 4; c *= 2) {
          const newSize = Math.min(2147483648, alignUp(
            Math.max(requestedSize, HEAPU8.length * (1 + 0.2 / c) + 100663296), 65536));
          try {
            memory.grow((newSize - HEAPU8.buffer.byteLength + 65535) >>> 16);
            HEAPU8 = new Uint8Array(memory.buffer);
            return true;
          } catch (_) {}
        }
        return false;
      },
    },
  });

  memory = instance.exports.c;
  HEAPU8 = new Uint8Array(memory.buffer);
  instance.exports.d(); // ___wasm_call_ctors

  return instance.exports;
}

class DenoiseProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._exports = null;
    this._memory = null;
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
    try {
      const exp = await loadRNNoise();
      this._memory = exp.c;
      this._state = exp.f(0);                  // _rnnoise_create(model=0)
      this._inputPtr = exp.g(FRAME_SIZE * 4);  // _malloc
      this._outputPtr = exp.g(FRAME_SIZE * 4); // _malloc
      this._exports = exp;
      this.port.postMessage({ type: 'ready' });
    } catch (err) {
      this.port.postMessage({ type: 'error', message: String(err && err.message || err) });
    }
  }

  _destroy() {
    if (!this._exports) return;
    this._exports.h(this._state);     // _rnnoise_destroy
    this._exports.i(this._inputPtr);  // _free
    this._exports.i(this._outputPtr); // _free
    this._exports = null;
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input || !output) return true;

    if (!this._exports) {
      output.set(input);
      return true;
    }

    for (let i = 0; i < input.length; i++) this._inBuf.push(input[i]);

    while (this._inBuf.length >= FRAME_SIZE) {
      const frame = this._inBuf.splice(0, FRAME_SIZE);
      const HEAPF32 = new Float32Array(this._memory.buffer);
      HEAPF32.set(frame, this._inputPtr >> 2);
      this._exports.j(this._state, this._outputPtr, this._inputPtr); // _rnnoise_process_frame
      const denoised = new Float32Array(this._memory.buffer)
        .subarray(this._outputPtr >> 2, (this._outputPtr >> 2) + FRAME_SIZE);
      for (const s of denoised) this._outBuf.push(s);
    }

    for (let i = 0; i < output.length; i++) {
      output[i] = this._outBuf.length > 0 ? this._outBuf.shift() : 0;
    }

    return true;
  }
}

registerProcessor('denoise-processor', DenoiseProcessor);
