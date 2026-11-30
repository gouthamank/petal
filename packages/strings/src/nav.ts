import { plural } from './format';

export const nav = {
    label: 'Navigation',
    home: 'Home',
    activity: {
        unread: 'Unread',
        mentions: (n: number) => plural(n, { one: '# unread mention', other: '# unread mentions' }),
    },
    switcher: {
        label: (current: string) => `Switch server, current: ${current}`,
        addServer: 'Add server',
    },
    server: {
        menu: 'Server menu',
        invite: 'Invite people',
        profile: 'Edit server profile',
        settings: 'Server settings',
        createChannel: 'Create channel',
        delete: 'Delete server',
        leave: 'Leave server',
        sections: { text: 'Text', voice: 'Voice' },
        createOfType: { text: 'Create text channel', voice: 'Create voice channel' },
    },
    channel: {
        sortable: 'Sortable channel',
        edit: (name: string) => `Edit ${name}`,
        someone: 'Someone',
    },
} as const;
