import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { strings } from '@petal/strings';
import {
    MESSAGE_PAGE_SIZE,
    type Message,
    type MessagePage,
    type Reaction,
    type SendMessageInput,
} from '@petal/protocol';
import type { Api } from './api';
import { friendly, randomKey, whenConnected, type PetalSocket } from './socket';
import { errorMessage } from './errors';

export interface ChatMessage extends Message {
    clientKey?: string;
    pending?: boolean;
    failed?: string;
    draft?: SendMessageInput;
}

export interface ChannelMessages {
    messages: ChatMessage[];
    hasMore: boolean;
    root?: ChatMessage;
}

export interface Scope {
    channelId: string;
    threadId?: string | null;
}

type TimelineKey = readonly [string, string];
const messagesKey = (channelId: string): TimelineKey => ['messages', channelId];
const threadKey = (rootId: string): TimelineKey => ['thread', rootId];
export const isTimelineKey = (key: readonly unknown[]) =>
    key[0] === 'messages' || key[0] === 'thread';
const keyFor = ({ channelId, threadId }: Scope) =>
    threadId ? threadKey(threadId) : messagesKey(channelId);
const pagePath = ({ channelId, threadId }: Scope) =>
    threadId ? `/api/messages/${threadId}/thread` : `/api/channels/${channelId}/messages`;

export const messagesQuery = (api: Api, channelId: string) =>
    queryOptions({
        queryKey: messagesKey(channelId),
        queryFn: async (): Promise<ChannelMessages> => {
            const page = await api.get<MessagePage>(
                `/api/channels/${channelId}/messages?limit=${MESSAGE_PAGE_SIZE}`,
            );
            return { messages: page.messages, hasMore: page.hasMore };
        },
        staleTime: Infinity,
    });

export const threadQuery = (api: Api, rootId: string) =>
    queryOptions({
        queryKey: threadKey(rootId),
        queryFn: async (): Promise<ChannelMessages> => {
            const page = await api.get<MessagePage & { root: Message }>(
                `/api/messages/${rootId}/thread?limit=${MESSAGE_PAGE_SIZE}`,
            );
            return { messages: page.messages, hasMore: page.hasMore, root: page.root };
        },
        staleTime: Infinity,
    });

export const timelineQuery = (api: Api, scope: Scope) =>
    scope.threadId ? threadQuery(api, scope.threadId) : messagesQuery(api, scope.channelId);

function sortMessages(list: ChatMessage[]): ChatMessage[] {
    return [...list].sort((a, b) => {
        if (!!a.pending !== !!b.pending || !!a.failed !== !!b.failed) {
            return Number(!!a.pending || !!a.failed) - Number(!!b.pending || !!b.failed);
        }
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

// A pending or failed copy whose nonce came back on a stored message was delivered after all.
function withoutDelivered(list: ChatMessage[]): ChatMessage[] {
    const delivered = new Set(
        list.filter((m) => !m.pending && !m.failed && m.nonce).map((m) => m.nonce),
    );
    return list.filter((m) => !(m.pending || m.failed) || !delivered.has(m.draft?.nonce));
}

function update(qc: QueryClient, scope: Scope, fn: (list: ChatMessage[]) => ChatMessage[]) {
    qc.setQueryData<ChannelMessages>(keyFor(scope), (data) =>
        data ? { ...data, messages: sortMessages(withoutDelivered(fn(data.messages))) } : data,
    );
}

// Refetches open timelines after a reconnect without dropping messages that never went out.
export async function refreshTimelines(api: Api, qc: QueryClient) {
    const timelines = qc.getQueryCache().findAll({ predicate: (q) => isTimelineKey(q.queryKey) });
    await Promise.all(
        timelines.map(async (query) => {
            const key = query.queryKey as TimelineKey;
            if (!query.isActive()) return qc.removeQueries({ queryKey: key, exact: true });
            const scope: Scope =
                key[0] === 'thread'
                    ? { channelId: '', threadId: key[1] }
                    : { channelId: key[1], threadId: null };
            const page = await api
                .get<MessagePage & { root?: Message }>(
                    `${pagePath(scope)}?limit=${MESSAGE_PAGE_SIZE}`,
                )
                .catch(() => null);
            if (!page) return;
            qc.setQueryData<ChannelMessages>(key, (data) => ({
                messages: sortMessages(
                    withoutDelivered([
                        ...page.messages,
                        ...(data?.messages ?? []).filter((m) => m.pending || m.failed),
                    ]),
                ),
                hasMore: page.hasMore,
                ...(page.root ? { root: page.root } : {}),
            }));
        }),
    );
}

export function upsertMessage(qc: QueryClient, message: ChatMessage, replaceId?: string) {
    if (!message.threadId) {
        qc.setQueryData<ChannelMessages>(threadKey(message.id), (data) =>
            data ? { ...data, root: message } : data,
        );
    }
    update(qc, message, (list) => {
        const previous = list.find((m) => m.id === message.id || m.id === replaceId);
        const clientKey = previous?.clientKey ?? replaceId ?? previous?.id;
        return [
            ...list.filter((m) => m.id !== message.id && m.id !== replaceId),
            clientKey && clientKey !== message.id ? { ...message, clientKey } : message,
        ];
    });
}

export function markDeleted(qc: QueryClient, scope: Scope, messageId: string) {
    update(qc, scope, (list) =>
        list.map((m) =>
            m.id === messageId
                ? {
                      ...m,
                      content: null,
                      attachments: [],
                      reactions: [],
                      deletedAt: new Date().toISOString(),
                  }
                : m,
        ),
    );
}

export function discardMessage(qc: QueryClient, scope: Scope, messageId: string) {
    update(qc, scope, (list) => list.filter((m) => m.id !== messageId));
}

export function setReactions(
    qc: QueryClient,
    scope: Scope,
    messageId: string,
    reactions: Reaction[],
) {
    update(qc, scope, (list) => list.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    if (!scope.threadId) {
        qc.setQueryData<ChannelMessages>(threadKey(messageId), (data) =>
            data?.root ? { ...data, root: { ...data.root, reactions } } : data,
        );
    }
}

export async function loadOlder(api: Api, qc: QueryClient, scope: Scope) {
    const data = qc.getQueryData<ChannelMessages>(keyFor(scope));
    const oldest = data?.messages.find((m) => !m.pending && !m.failed);
    if (!data?.hasMore || !oldest) return;
    const page = await api.get<MessagePage>(
        `${pagePath(scope)}?limit=${MESSAGE_PAGE_SIZE}&before=${oldest.id}`,
    );
    qc.setQueryData<ChannelMessages>(keyFor(scope), (current) =>
        current
            ? {
                  ...current,
                  hasMore: page.hasMore,
                  messages: sortMessages([
                      ...page.messages.filter((m) => !current.messages.some((c) => c.id === m.id)),
                      ...current.messages,
                  ]),
              }
            : current,
    );
}

const SEND_TIMEOUT_MS = 10_000;
let pendingSeq = 0;

export async function sendMessage(
    socket: PetalSocket,
    qc: QueryClient,
    me: { id: string; name: string; image: string | null },
    input: SendMessageInput,
    replyTo: Message['replyTo'] = null,
    retryId?: string,
) {
    const tempId = retryId ?? `pending-${Date.now()}-${pendingSeq++}`;
    const draft = { ...input, nonce: input.nonce ?? randomKey() };
    const temp: ChatMessage = {
        id: tempId,
        channelId: input.channelId,
        threadId: input.threadId ?? null,
        thread: null,
        authorId: me.id,
        authorName: me.name,
        authorImage: me.image,
        content: input.content?.trim() || null,
        replyTo,
        mentions: [],
        attachments: [],
        reactions: [],
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        pending: true,
        draft,
    };
    upsertMessage(qc, temp);
    try {
        // Queued while offline; the timeout only starts once it is actually sent.
        await whenConnected(socket);
        const res = friendly<Message>(
            await socket.timeout(SEND_TIMEOUT_MS).emitWithAck('message:send', draft),
        );
        if (res.ok) upsertMessage(qc, res.data, tempId);
        else upsertMessage(qc, { ...temp, pending: false, failed: errorMessage(res.error) });
    } catch {
        upsertMessage(qc, {
            ...temp,
            pending: false,
            failed: strings.chat.message.failed.timeout,
        });
    }
}
