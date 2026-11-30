import { useEffect, useState } from 'react';
import { strings } from '@petal/strings';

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
        md.addEventListener?.('devicechange', load);
        return () => md.removeEventListener?.('devicechange', load);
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
