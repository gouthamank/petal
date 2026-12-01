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

// RNNoise works on 16-bit sample values; Web Audio hands over floats in -1..1.
const SCALE = 32768;
const OUT_CAPACITY = FRAME_SIZE * 4;

class DenoiseProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._exports = null;
    this._memory = null;
    this._state = 0;
    this._inputPtr = 0;
    this._outputPtr = 0;
    this._in = new Float32Array(FRAME_SIZE);
    this._inLen = 0;
    this._out = new Float32Array(OUT_CAPACITY);
    this._outRead = 0;
    this._outWrite = 0;
    this._outLen = 0;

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

  _frame() {
    // The heap can grow and detach the old buffer, so the view is taken fresh per frame.
    const heap = new Float32Array(this._memory.buffer);
    heap.set(this._in, this._inputPtr >> 2);
    this._exports.j(this._state, this._outputPtr, this._inputPtr); // _rnnoise_process_frame
    const base = this._outputPtr >> 2;
    for (let k = 0; k < FRAME_SIZE; k++) {
      this._out[this._outWrite] = heap[base + k] / SCALE;
      this._outWrite = (this._outWrite + 1) % OUT_CAPACITY;
      if (this._outLen < OUT_CAPACITY) this._outLen++;
      else this._outRead = (this._outRead + 1) % OUT_CAPACITY;
    }
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input || !output) return true;

    if (!this._exports) {
      output.set(input);
      return true;
    }

    for (let i = 0; i < input.length; i++) {
      this._in[this._inLen++] = input[i] * SCALE;
      if (this._inLen === FRAME_SIZE) {
        this._frame();
        this._inLen = 0;
      }
    }

    for (let i = 0; i < output.length; i++) {
      if (this._outLen > 0) {
        output[i] = this._out[this._outRead];
        this._outRead = (this._outRead + 1) % OUT_CAPACITY;
        this._outLen--;
      } else {
        output[i] = 0;
      }
    }

    return true;
  }
}

registerProcessor('denoise-processor', DenoiseProcessor);
