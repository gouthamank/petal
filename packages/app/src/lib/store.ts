import { useSyncExternalStore } from 'react';

export function createStore<T>(initial: T) {
    let value = initial;
    const listeners = new Set<() => void>();
    return {
        get: () => value,
        set(next: T) {
            value = next;
            listeners.forEach((l) => l());
        },
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        use(): T {
            return useSyncExternalStore(
                (l) => {
                    listeners.add(l);
                    return () => listeners.delete(l);
                },
                () => value,
            );
        },
    };
}
