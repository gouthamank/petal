import { shell, systemPreferences, type Session } from 'electron';
import type { PrivacyPane } from '#desktop/shared';

const ALWAYS = ['display-capture', 'clipboard-sanitized-write', 'fullscreen', 'notifications'];

async function macMediaAccess(types: string[]): Promise<boolean> {
    if (process.platform !== 'darwin') return true;
    for (const type of types) {
        const device = type === 'video' ? 'camera' : type === 'audio' ? 'microphone' : null;
        if (device && !(await systemPreferences.askForMediaAccess(device))) return false;
    }
    return true;
}

export function installPermissions(ses: Session): void {
    ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
        if (permission === 'media') {
            const types = 'mediaTypes' in details ? (details.mediaTypes ?? []) : [];
            void macMediaAccess(types).then(callback);
            return;
        }
        callback(ALWAYS.includes(permission));
    });
}

const macPanes: Record<PrivacyPane, string> = {
    screen: 'Privacy_ScreenCapture',
    microphone: 'Privacy_Microphone',
    camera: 'Privacy_Camera',
};
const winPanes: Partial<Record<PrivacyPane, string>> = {
    microphone: 'ms-settings:privacy-microphone',
    camera: 'ms-settings:privacy-webcam',
};

export function openPrivacySettings(pane: PrivacyPane): void {
    if (process.platform === 'darwin') {
        void shell.openExternal(
            `x-apple.systempreferences:com.apple.preference.security?${macPanes[pane]}`,
        );
    } else if (process.platform === 'win32' && winPanes[pane]) {
        void shell.openExternal(winPanes[pane]);
    }
}

export const screenPermission = () =>
    process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted';
