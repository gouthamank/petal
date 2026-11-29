import type { PetalBridge } from '../shared';

declare global {
    interface Window {
        petal: PetalBridge;
    }
}
