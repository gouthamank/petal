import { createStore } from '#app/lib/store';

export const inspectorOpen = createStore(false);
export const inspectorPopped = createStore(false);

export function toggleInspector() {
    if (inspectorPopped.get()) inspectorPopped.set(false);
    else inspectorOpen.set(!inspectorOpen.get());
}

export function popOutInspector() {
    inspectorOpen.set(false);
    inspectorPopped.set(true);
}

export function dockInspector() {
    inspectorPopped.set(false);
    inspectorOpen.set(true);
}
