import { useSyncExternalStore } from 'react';

export interface Toast {
    id: number;
    text: string;
    tone: 'info' | 'error' | 'success';
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach((l) => l());

export function toast(text: string, tone: Toast['tone'] = 'info') {
    const id = nextId++;
    toasts = [...toasts, { id, text, tone }];
    publish();
    setTimeout(() => dismiss(id), 4000);
}

export function dismiss(id: number) {
    toasts = toasts.filter((t) => t.id !== id);
    publish();
}

export function useToasts(): Toast[] {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => toasts,
    );
}
