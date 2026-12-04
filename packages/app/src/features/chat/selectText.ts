import { createStore } from '#app/lib/store';

export const selectingText = createStore<string | null>(null);

// Lifts the phone's no-select on one message and selects it, so the system handles and menu take over.
export function selectMessageText(id: string) {
    selectingText.set(id);
    requestAnimationFrame(() => {
        const row = document.querySelector(`[data-message-id="${CSS.escape(id)}"]`);
        if (!row) return;
        const range = document.createRange();
        range.selectNodeContents(row.querySelector('[data-markdown]') ?? row);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        const stop = (e: PointerEvent) => {
            if (row.contains(e.target as Node)) return;
            document.removeEventListener('pointerdown', stop, true);
            if (selectingText.get() === id) selectingText.set(null);
        };
        document.addEventListener('pointerdown', stop, true);
    });
}
