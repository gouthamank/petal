import '@testing-library/jest-dom/vitest';

// jsdom lacks the pointer capture and scrolling APIs Radix Select calls.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};
// jsdom has these but only to say "Not implemented"; the app calls them in passing.
window.scrollTo = () => {};
window.focus = () => {};
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// Real-timer integration tests: timer updates land outside act. Per test, as Testing Library's beforeAll turns it back on.
beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
});

afterEach(() => sessionStorage.clear());
