import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';

const reloaders = new Set<() => void>();

// Labels only appear after a permission grant, which fires no devicechange in every browser.
export const reloadDevices = () => reloaders.forEach((reload) => reload());

export function useMediaDevices() {
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    useEffect(() => {
        const md = navigator.mediaDevices;
        if (!md?.enumerateDevices) return;
        const load = () =>
            void md
                .enumerateDevices()
                .then(setDevices)
                .catch(() => {});
        load();
        reloaders.add(load);
        md.addEventListener?.('devicechange', load);
        return () => {
            reloaders.delete(load);
            md.removeEventListener?.('devicechange', load);
        };
    }, []);
    const of = (kind: MediaDeviceKind) =>
        devices
            .filter((d) => d.kind === kind && d.deviceId)
            .map((d, i) => ({
                id: d.deviceId,
                label: d.label || strings.voice.devices.fallback[kind](i + 1),
                named: !!d.label,
            }));
    return { mics: of('audioinput'), cameras: of('videoinput'), speakers: of('audiooutput') };
}
