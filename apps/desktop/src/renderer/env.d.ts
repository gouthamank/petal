import type { PetalBridge } from '#desktop/shared';

declare global {
    interface Window {
        petal: PetalBridge;
    }
}
