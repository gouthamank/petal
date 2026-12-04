import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Channel } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Icon, type Action } from '@petal/ui';
import { can } from '#app/lib/permissions';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { membersQuery } from '#app/lib/queries';
import { isUnread, readsQuery } from '#app/lib/reads';
import { useServices } from '#app/lib/services';
import { useSettingsLayer } from '#app/lib/settings';
import { voice } from '#app/voice/store';
import { featuredTile, fullscreenTile, pinnedTile } from '#app/features/voice/stage';
import {
    channelActions,
    useCopyChannelLink,
    useMarkRead,
    type ChannelEdit,
} from '#app/features/nav/serverActions';
import { EditChannelDialog } from './dialogs/EditChannelDialog';
import { usePermissions } from './useServer';

// The channel's ⋯ menu: the same actions from its header and from a long-press in the channel list.
export function useChannelMenu(
    channel: Channel,
    {
        onMembers,
        onPage,
        onEditRoles,
    }: {
        onMembers(): void;
        // Full screen needs the call's stage on screen, so it only appears on the channel's own page.
        onPage: boolean;
        onEditRoles?(): void;
    },
) {
    const { api } = useServices();
    const perms = usePermissions();
    const serverId = perms.detail.server.id;
    const members = useQuery(membersQuery(api, serverId)).data;
    const reads = useQuery(readsQuery(api, serverId)).data;
    const markRead = useMarkRead(serverId);
    const copyLink = useCopyChannelLink();
    const settingsLayer = useSettingsLayer();
    const p = prefs.use();
    const v = voice.use();
    const [editing, setEditing] = useState<ChannelEdit | null>(null);
    const inThisCall = v.channelId === channel.id && v.status === 'connected';
    const stage = strings.voice.stage;

    const groups: Action[][] = [
        ...(inThisCall
            ? [
                  (['grid', 'speaker'] as const).map((layout) => ({
                      key: layout,
                      icon: layout === 'grid' ? '▦' : '▣',
                      label: stage.layouts[layout],
                      hint: p.callLayout === layout ? <Icon name="check" /> : undefined,
                      onSelect: () => {
                          if (layout === 'grid') pinnedTile.set(null);
                          updatePrefs({ callLayout: layout });
                      },
                  })),
                  [
                      ...(onPage
                          ? [
                                {
                                    key: 'full',
                                    icon: '⤢',
                                    label: stage.fullscreenAction,
                                    onSelect: () => fullscreenTile.set(featuredTile.get()),
                                },
                            ]
                          : []),
                      {
                          key: 'voice',
                          icon: '⚙',
                          label: stage.voiceSettings,
                          onSelect: () => settingsLayer.open('voice'),
                      },
                  ],
              ]
            : []),
        ...channelActions({
            unread: isUnread(reads?.find((r) => r.channelId === channel.id)),
            editable: can(perms.channel(channel.id), 'manageChannels'),
            markRead: () => markRead([channel.id]),
            copyLink: () => void copyLink(channel),
            edit: setEditing,
            members: { count: members?.length, open: onMembers },
        }),
    ];

    const title = (
        <span className="block">
            <span className="petal-content text-fg">
                <span className="text-accent">{channel.type === 'text' ? '#' : '♪'}</span>{' '}
                {channel.name}
            </span>
            {channel.topic && (
                <span className="petal-content block text-[0.9em] font-normal whitespace-normal text-dim">
                    {channel.topic}
                </span>
            )}
        </span>
    );

    const dialog = editing && (
        <EditChannelDialog
            open
            onOpenChange={(open) => !open && setEditing(null)}
            channel={channel}
            initial={editing}
            onEditRoles={onEditRoles}
        />
    );

    return { groups, title, dialog, busy: editing !== null };
}
