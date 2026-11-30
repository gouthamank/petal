import type { ReactNode } from 'react';
import { createStore } from './store';

export interface StatusMessage {
    id: number;
    text: ReactNode;
    tone: 'info' | 'error' | 'success';
}

export const status = createStore<StatusMessage | null>(null);

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

export function flash(text: ReactNode, tone: StatusMessage['tone'] = 'info') {
    status.set({ id: nextId++, text, tone });
    clearTimeout(timer);
    timer = setTimeout(() => status.set(null), 4500);
}
