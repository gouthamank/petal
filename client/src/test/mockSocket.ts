// Manual mock for src/socket.ts
// Tests import this via vi.mock('@/socket')

type Listener = (...args: unknown[]) => void;

const listeners: Record<string, Listener[]> = {};

const socket = {
  _listeners: listeners,

  on(event: string, fn: Listener) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
  },
  off(event: string, fn?: Listener) {
    if (!listeners[event]) return;
    listeners[event] = fn ? listeners[event].filter((f) => f !== fn) : [];
  },
  once(event: string, fn: Listener) {
    const wrapper: Listener = (...args) => {
      this.off(event, wrapper);
      fn(...args);
    };
    this.on(event, wrapper);
  },
  emit: vi.fn(),

  // Test helper — trigger an event as if it came from the server
  _trigger(event: string, ...args: unknown[]) {
    (listeners[event] || []).forEach((fn) => fn(...args));
  },
  // Test helper — clear all registered listeners and mock call history
  _reset() {
    Object.keys(listeners).forEach((k) => delete listeners[k]);
    socket.emit.mockClear();
  },
};

export default socket;
