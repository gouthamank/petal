import { plural } from './format';

export const nav = {
    label: 'Navigation',
    home: 'Home',
    activity: {
        unread: 'Unread',
        mentions: (n: number) => plural(n, { one: '# unread mention', other: '# unread mentions' }),
    },
    switcher: {
        action: 'switch server',
        addServer: 'Add server',
    },
    server: {
        menu: 'Server menu',
        invite: 'Invite people',
        settings: 'Server settings',
        createChannel: 'Create channel',
        delete: 'Delete server',
        leave: 'Leave server',
        members: 'Members',
        memberCount: (n: number) => plural(n, { one: '# member', other: '# members' }),
        youOwn: 'You own this server',
        markAllRead: 'Mark all as read',
        reorder: 'Reorder channels',
        sections: { text: 'Text', voice: 'Voice' },
        createOfType: { text: 'Create text channel', voice: 'Create voice channel' },
    },
    reorder: {
        title: 'Reorder channels',
        hint: 'Drag ≡ to move a channel. Text and voice stay in their own sections.',
        done: 'Done',
        handle: (name: string) => `Move ${name}`,
    },
    channel: {
        sortable: 'Sortable channel',
        edit: (name: string) => `Edit ${name}`,
        actionsFor: (name: string) => `Actions for ${name}`,
        markRead: 'Mark as read',
        copyLink: 'Copy link',
        linkCopied: 'Link copied',
        editChannel: 'Edit channel',
        permissions: 'Permissions',
        delete: 'Delete channel',
        someone: 'Someone',
    },
} as const;
