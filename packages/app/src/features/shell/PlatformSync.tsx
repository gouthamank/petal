import { useEffect, useRef } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import { dmsQuery, isDmUnread } from '#app/lib/dms';
import { serversQuery } from '#app/lib/queries';
import { readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { useSettingsLayer } from '#app/lib/settings';
import { updateReady } from '#app/lib/updates';
import { leaveVoice, toggleDeafen, toggleMute } from '#app/voice/controller';
import { voice } from '#app/voice/store';

function useUnreadCount(): number {
    const { api } = useServices();
    const servers = useQuery(serversQuery(api)).data ?? [];
    const dms = useQuery(dmsQuery(api)).data ?? [];
    const reads = useQueries({ queries: servers.map((s) => readsQuery(api, s.id)) });
    const mentions = reads.reduce(
        (n, r) => n + (r.data ?? []).reduce((m, c) => m + c.mentionCount, 0),
        0,
    );
    return mentions + dms.filter(isDmUnread).length;
}

export function PlatformSync() {
    const { platform } = useServices();
    const unread = useUnreadCount();
    const v = voice.use();
    const inCall = v.status === 'connected' || v.status === 'reconnecting';

    useEffect(() => {
        if (platform.setBadge) platform.setBadge(unread);
        else document.title = unread ? strings.shell.documentTitle(unread) : strings.shell.appName;
    }, [platform, unread]);

    useEffect(() => {
        platform.tray?.setState({ inCall, muted: v.muted, deafened: v.deafened });
    }, [platform, inCall, v.muted, v.deafened]);

    useEffect(
        () =>
            platform.tray?.onAction((action) => {
                if (action === 'mute') void toggleMute();
                else if (action === 'deafen') void toggleDeafen();
                else void leaveVoice();
            }),
        [platform],
    );

    useEffect(() => platform.updates?.onReady((version) => updateReady.set(version)), [platform]);

    const openSettings = useSettingsLayer().open;
    const openRef = useRef(openSettings);
    openRef.current = openSettings;
    useEffect(
        () =>
            platform.onMenuAction?.((action) =>
                openRef.current(action === 'about' ? 'about' : 'profile'),
            ),
        [platform],
    );

    return null;
}
