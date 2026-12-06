import { randomUUID } from 'node:crypto';
import { desktopCapturer, ipcMain, webContents, type Session, type WebContents } from 'electron';
import { IPC, type ScreenPick, type ScreenPickRequest } from '#desktop/shared';
import { screenPermission } from './permissions';
import { answerScreenAudio, nativeScreenAudio, stopScreenAudio } from './screenAudio';

type Source = Electron.DesktopCapturerSource;
type Reply = Parameters<NonNullable<Parameters<Session['setDisplayMediaRequestHandler']>[0]>>[1];

const PICK_TIMEOUT_MS = 120_000;
const pending = new Map<
    string,
    { reply: Reply; sources: Source[]; timer: NodeJS.Timeout; target: WebContents }
>();

export function installScreenPicker(ses: Session, fallback: () => WebContents | undefined): void {
    ses.setDisplayMediaRequestHandler((request, reply) => {
        // fromFrame can miss for the top frame; the main window is the only one that captures.
        const target = (request.frame && webContents.fromFrame(request.frame)) || fallback();
        if (!target) return reply(null);
        void desktopCapturer
            .getSources({
                types: ['screen', 'window'],
                thumbnailSize: { width: 320, height: 180 },
                fetchWindowIcons: true,
            })
            .then((all) => {
                const sources = all.filter((s) => s.name && !s.thumbnail.isEmpty());
                const id = randomUUID();
                const timer = setTimeout(() => settle(id, null), PICK_TIMEOUT_MS);
                pending.set(id, { reply, sources, timer, target });
                const payload: ScreenPickRequest = {
                    sources: sources.map((s) => ({
                        id: s.id,
                        name: s.name,
                        kind: s.id.startsWith('screen:') ? 'screen' : 'window',
                        thumbnail: s.thumbnail.toDataURL(),
                        icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
                    })),
                    audio: process.platform === 'win32' || nativeScreenAudio(),
                    permission: screenPermission(),
                };
                target.send(IPC.screenPick, id, payload);
            })
            .catch(() => reply(null));
    });

    ipcMain.on(IPC.screenPicked, (_event, id: string, pick: ScreenPick | null) => settle(id, pick));
    ipcMain.on(IPC.screenAudioStop, stopScreenAudio);
}

function settle(id: string, pick: ScreenPick | null): void {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    const source = pick && entry.sources.find((s) => s.id === pick.sourceId);
    if (!source) return entry.reply(null);
    try {
        // The page asks for restrictOwnAudio, which turns loopback into system audio minus Petal.
        const loopback = pick.audio && process.platform === 'win32';
        // Electron rejects an audio key that is present but undefined.
        entry.reply(loopback ? { video: source, audio: 'loopback' } : { video: source });
        if (process.platform === 'darwin')
            answerScreenAudio(entry.target, pick.audio ? source.id : null);
    } catch (err) {
        console.error('[screen] capture failed', err);
    }
}
