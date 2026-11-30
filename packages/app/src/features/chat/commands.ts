import { can, type Invite, type PublicConfig } from '@petal/protocol';
import { strings } from '@petal/strings';
import { addSystemLine, noteNudge } from '#app/lib/ephemeral';
import { openOverlay } from '#app/lib/overlays';
import type { Services } from '#app/lib/services';
import type { PetalSocket } from '#app/lib/socket';
import { flash } from '#app/lib/status';
import type { ChatTarget } from '#app/lib/target';
import { named } from '#app/lib/rich';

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

const s = strings.chat.commands;

export const commands: Command[] = [
    {
        name: '/me',
        ...s.me,
        run: ({ args, send }) => {
            if (!args) return flash(s.meUsage, 'error');
            send(`/me ${args}`);
        },
    },
    {
        name: '/shrug',
        ...s.shrug,
        run: ({ args, send }) => send(`${args} ¯\\_(ツ)_/¯`.trim()),
    },
    {
        name: '/nudge',
        ...s.nudge,
        run: async ({ socket, target, services }) => {
            if (!socket) return flash(strings.chat.notConnected, 'error');
            const res = await socket.emitWithAck('nudge', { channelId: target.channelId });
            if (!res.ok) return flash(res.error.message, 'error');
            addSystemLine(target.channelId, strings.chat.system.youNudged);
            noteNudge(target.channelId);
            services.platform.shakeWindow?.();
        },
    },
    {
        name: '/nick',
        ...s.nick,
        serverOnly: true,
        run: async ({ args, target, services }) => {
            await services.api.patch(`/api/servers/${target.serverId}/members/me`, {
                nickname: args,
            });
            flash(args ? named(s.nickSet, { name: args }) : s.nickCleared, 'success');
        },
    },
    {
        name: '/topic',
        ...s.topic,
        serverOnly: true,
        run: async ({ args, target, services }) => {
            if (!target.role || !can(target.role, 'channel:manage'))
                return flash(s.topicAdminsOnly, 'error');
            await services.api.patch(`/api/channels/${target.channelId}`, { topic: args || null });
            flash(args ? s.topicUpdated : s.topicCleared, 'success');
        },
    },
    {
        name: '/invite',
        ...s.invite,
        serverOnly: true,
        run: async ({ target, services }) => {
            const [invite, config] = await Promise.all([
                services.api.post<Invite>(`/api/servers/${target.serverId}/invites`, {}),
                services.api.get<PublicConfig>('/api/config'),
            ]);
            await navigator.clipboard.writeText(`${config.appUrl}/invite/${invite.code}`);
            flash(s.inviteCopied, 'success');
        },
    },
    {
        name: '/keys',
        ...s.keys,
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
