import { can, type Invite, type PublicConfig } from '@petal/protocol';
import { addSystemLine, noteNudge } from '../../lib/ephemeral';
import { openOverlay } from '../../lib/overlays';
import type { Services } from '../../lib/services';
import type { PetalSocket } from '../../lib/socket';
import { flash } from '../../lib/status';
import type { ChatTarget } from '../../lib/target';

export interface CommandContext {
    args: string;
    target: ChatTarget;
    services: Services;
    socket: PetalSocket | null;
    send(content: string): void;
}

export interface Command {
    name: string;
    usage: string;
    hint: string;
    serverOnly?: boolean;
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
        run: async ({ socket, target, services }) => {
            if (!socket) return flash('not connected', 'error');
            const res = await socket.emitWithAck('nudge', { channelId: target.channelId });
            if (!res.ok) return flash(res.error.message.toLowerCase(), 'error');
            addSystemLine(target.channelId, 'you sent a nudge');
            noteNudge(target.channelId);
            services.platform.shakeWindow?.();
        },
    },
    {
        name: '/nick',
        usage: '/nick [name]',
        hint: 'set or clear your nickname in this server',
        serverOnly: true,
        run: async ({ args, target, services }) => {
            await services.api.patch(`/api/servers/${target.serverId}/members/me`, {
                nickname: args,
            });
            flash(args ? `nickname set to ${args}` : 'nickname cleared', 'success');
        },
    },
    {
        name: '/topic',
        usage: '/topic [text]',
        hint: 'set the channel topic (admins)',
        serverOnly: true,
        run: async ({ args, target, services }) => {
            if (!target.role || !can(target.role, 'channel:manage'))
                return flash('only admins can change the topic', 'error');
            await services.api.patch(`/api/channels/${target.channelId}`, { topic: args || null });
            flash(args ? 'topic updated' : 'topic cleared', 'success');
        },
    },
    {
        name: '/invite',
        usage: '/invite',
        hint: 'copy an invite link (1 day)',
        serverOnly: true,
        run: async ({ target, services }) => {
            const [invite, config] = await Promise.all([
                services.api.post<Invite>(`/api/servers/${target.serverId}/invites`, {}),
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

const available = (target: Pick<ChatTarget, 'serverId'>) =>
    commands.filter((c) => !c.serverOnly || target.serverId);

export function matchCommands(value: string, target: Pick<ChatTarget, 'serverId'>): Command[] {
    if (!value.startsWith('/') || /\s/.test(value)) return [];
    const q = value.toLowerCase();
    return available(target).filter((c) => c.name.startsWith(q));
}

export function findCommand(
    value: string,
    target: Pick<ChatTarget, 'serverId'>,
): { command: Command; args: string } | null {
    const match = value.match(/^(\/\S+)(?:\s+([\s\S]*))?$/);
    const command = match && available(target).find((c) => c.name === match[1]!.toLowerCase());
    return command ? { command, args: (match[2] ?? '').trim() } : null;
}
