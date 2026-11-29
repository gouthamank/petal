import { queryOptions, type QueryClient } from '@tanstack/react-query';
import {
    MESSAGE_PAGE_SIZE,
    type Message,
    type MessagePage,
    type Reaction,
    type SendMessageInput,
} from '@petal/protocol';
import type { Api } from './api';
import type { PetalSocket } from './socket';

export interface ChatMessage extends Message {
    clientKey?: string;
    pending?: boolean;
    failed?: string;
    draft?: SendMessageInput;
}

export interface ChannelMessages {
    messages: ChatMessage[];
    hasMore: boolean;
}

export const messagesKey = (channelId: string) => ['messages', channelId] as const;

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

function sortMessages(list: ChatMessage[]): ChatMessage[] {
    return [...list].sort((a, b) => {
        if (!!a.pending !== !!b.pending || !!a.failed !== !!b.failed) {
            return Number(!!a.pending || !!a.failed) - Number(!!b.pending || !!b.failed);
        }
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

function update(qc: QueryClient, channelId: string, fn: (list: ChatMessage[]) => ChatMessage[]) {
    qc.setQueryData<ChannelMessages>(messagesKey(channelId), (data) =>
        data ? { ...data, messages: sortMessages(fn(data.messages)) } : data,
    );
}

export function upsertMessage(qc: QueryClient, message: ChatMessage, replaceId?: string) {
    update(qc, message.channelId, (list) => {
        const previous = list.find((m) => m.id === message.id || m.id === replaceId);
        const clientKey = previous?.clientKey ?? replaceId ?? previous?.id;
        return [
            ...list.filter((m) => m.id !== message.id && m.id !== replaceId),
            clientKey && clientKey !== message.id ? { ...message, clientKey } : message,
        ];
    });
}

export function markDeleted(qc: QueryClient, channelId: string, messageId: string) {
    update(qc, channelId, (list) =>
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

export function discardMessage(qc: QueryClient, channelId: string, messageId: string) {
    update(qc, channelId, (list) => list.filter((m) => m.id !== messageId));
}

export function setReactions(
    qc: QueryClient,
    channelId: string,
    messageId: string,
    reactions: Reaction[],
) {
    update(qc, channelId, (list) =>
        list.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
    );
}

export async function loadOlder(api: Api, qc: QueryClient, channelId: string) {
    const data = qc.getQueryData<ChannelMessages>(messagesKey(channelId));
    const oldest = data?.messages.find((m) => !m.pending && !m.failed);
    if (!data?.hasMore || !oldest) return;
    const page = await api.get<MessagePage>(
        `/api/channels/${channelId}/messages?limit=${MESSAGE_PAGE_SIZE}&before=${oldest.id}`,
    );
    qc.setQueryData<ChannelMessages>(messagesKey(channelId), (current) =>
        current
            ? {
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
    const temp: ChatMessage = {
        id: tempId,
        channelId: input.channelId,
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
        draft: input,
    };
    upsertMessage(qc, temp);
    try {
        const res = await socket.timeout(SEND_TIMEOUT_MS).emitWithAck('message:send', input);
        if (res.ok) upsertMessage(qc, res.data, tempId);
        else
            upsertMessage(qc, { ...temp, pending: false, failed: res.error.message.toLowerCase() });
    } catch {
        upsertMessage(qc, {
            ...temp,
            pending: false,
            failed: 'not sent, the connection timed out',
        });
    }
}
