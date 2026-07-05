// Manual mock for src/socket.js
// Tests import this via vi.mock('../socket') or vi.mock('../../socket')

const listeners = {};

const socket = {
  _listeners: listeners,

  on(event, fn) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
  },
  off(event, fn) {
    if (!listeners[event]) return;
    listeners[event] = fn ? listeners[event].filter((f) => f !== fn) : [];
  },
  once(event, fn) {
    const wrapper = (...args) => { this.off(event, wrapper); fn(...args); };
    this.on(event, wrapper);
  },
  emit: vi.fn(),

  // Test helper — trigger an event as if it came from the server
  _trigger(event, ...args) {
    (listeners[event] || []).forEach((fn) => fn(...args));
  },
  // Test helper — clear all registered listeners and mock call history
  _reset() {
    Object.keys(listeners).forEach((k) => delete listeners[k]);
    socket.emit.mockClear();
  },
};

export default socket;
