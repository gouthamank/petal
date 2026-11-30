import { createStore } from './store';

export type Overlay =
    'palette' | 'keys' | 'formatting' | 'create-server' | 'join-server' | 'new-dm' | null;

export const overlay = createStore<Overlay>(null);
export const openOverlay = (o: Overlay) => overlay.set(o);
export const closeOverlay = () => overlay.set(null);
