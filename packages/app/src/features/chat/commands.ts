import {
    can,
    type Channel,
    type Invite,
    type MemberRole,
    type PublicConfig,
} from '@petal/protocol';
import { addSystemLine, noteNudge } from '../../lib/ephemeral';
import { openOverlay } from '../../lib/overlays';
import type { Services } from '../../lib/services';
import type { PetalSocket } from '../../lib/socket';
import { flash } from '../../lib/status';

export interface CommandContext {
    args: string;
    channel: Channel;
    role: MemberRole;
    services: Services;
    socket: PetalSocket | null;
    send(content: string): void;
}

export interface Command {
    name: string;
    usage: string;
    hint: string;
    run(ctx: CommandContext): Promise<void> | void;
}

export const commands: Command[] = [
    {
        name: '/me',
        usage: '/me <action>',
        hint: 'describe what you are doing',
        run: ({ args, send }) => {
            if (!args) return flash('usage: /me <action>', 'error');
            send(`/me ${args}`);
        },
    },
    {
        name: '/shrug',
        usage: '/shrug [text]',
        hint: 'append ¯\\_(ツ)_/¯',
        run: ({ args, send }) => send(`${args} ¯\\_(ツ)_/¯`.trim()),
    },
    {
        name: '/nudge',
        usage: '/nudge',
        hint: 'give everyone here a little shake',
        run: async ({ socket, channel, services }) => {
            if (!socket) return flash('not connected', 'error');
            const res = await socket.emitWithAck('nudge', { channelId: channel.id });
            if (!res.ok) return flash(res.error.message.toLowerCase(), 'error');
            addSystemLine(channel.id, 'you sent a nudge');
            noteNudge(channel.id);
            services.platform.shakeWindow?.();
        },
    },
    {
        name: '/nick',
        usage: '/nick [name]',
        hint: 'set or clear your nickname in this server',
        run: async ({ args, channel, services }) => {
            await services.api.patch(`/api/servers/${channel.serverId}/members/me`, {
                nickname: args,
            });
            flash(args ? `nickname set to ${args}` : 'nickname cleared', 'success');
        },
    },
    {
        name: '/topic',
        usage: '/topic [text]',
        hint: 'set the channel topic (admins)',
        run: async ({ args, channel, role, services }) => {
            if (!can(role, 'channel:manage'))
                return flash('only admins can change the topic', 'error');
            await services.api.patch(`/api/channels/${channel.id}`, { topic: args || null });
            flash(args ? 'topic updated' : 'topic cleared', 'success');
        },
    },
    {
        name: '/invite',
        usage: '/invite',
        hint: 'copy an invite link (1 day)',
        run: async ({ channel, services }) => {
            const [invite, config] = await Promise.all([
                services.api.post<Invite>(`/api/servers/${channel.serverId}/invites`, {}),
                services.api.get<PublicConfig>('/api/config'),
            ]);
            await navigator.clipboard.writeText(`${config.appUrl}/invite/${invite.code}`);
            flash('invite link copied · expires in 1 day', 'success');
        },
    },
    {
        name: '/keys',
        usage: '/keys',
        hint: 'show keyboard shortcuts',
        run: () => openOverlay('keys'),
    },
];

export function matchCommands(value: string): Command[] {
    if (!value.startsWith('/') || /\s/.test(value)) return [];
    const q = value.toLowerCase();
    return commands.filter((c) => c.name.startsWith(q));
}

export function findCommand(value: string): { command: Command; args: string } | null {
    const match = value.match(/^(\/\S+)(?:\s+([\s\S]*))?$/);
    const command = match && commands.find((c) => c.name === match[1]!.toLowerCase());
    return command ? { command, args: (match[2] ?? '').trim() } : null;
}
