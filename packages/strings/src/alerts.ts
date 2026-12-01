import { plural } from './format';

export const alerts = {
    someone: 'Someone',
    conversation: 'a conversation',
    files: (n: number) => plural(n, { one: '[# file]', other: '[# files]' }),
    calling: '{name} is calling',
    callBody: 'Open Petal to answer',
    declined: '{name} declined the call',
    removed: {
        kicked: 'You were removed from {server}',
        deleted: 'Server deleted: {server}',
    },
    inConversation: '{name} in {conversation}',
    newMessage: 'New message from {name}',
    mentioned: '{name} mentioned you',
    mentionedIn: '{name} mentioned you in #{channel}',
    inChannel: '{name} in #{channel} ({server})',
    hiddenBody: 'New message',
    nudged: '{name} nudged you',
} as const;
