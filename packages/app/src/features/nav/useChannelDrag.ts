import { useEffect, useRef } from 'react';
import {
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { type Channel, type ServerDetail } from '@petal/protocol';
import { moveChannel } from '#app/lib/channels';
import { errorMessage } from '#app/lib/errors';
import { keys } from '#app/lib/queries';
import { useServices } from '#app/lib/services';
import { flash } from '#app/lib/status';

// Desktop drag-to-reorder: the sensors, the click a drag would otherwise follow, and saving the new order.
export function useChannelDrag(serverId: string, channels: Channel[]) {
    const { api, queryClient } = useServices();
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        // Enter must keep opening the focused channel link, so only Space picks a channel up.
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
            keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
        }),
    );

    const lastDragEnd = useRef(0);
    // dnd-kit stops the post-drag click before React sees it, so the link's href must be cancelled natively.
    useEffect(() => {
        const cancel = (e: globalThis.MouseEvent) => {
            if (Date.now() - lastDragEnd.current < 250) e.preventDefault();
        };
        window.addEventListener('click', cancel, true);
        return () => window.removeEventListener('click', cancel, true);
    }, []);

    const onDragEnd = async ({ active, over }: DragEndEvent) => {
        lastDragEnd.current = Date.now();
        if (!over) return;
        const next = moveChannel(channels, String(active.id), String(over.id));
        if (!next) return;
        const key = keys.server(serverId);
        const previous = queryClient.getQueryData<ServerDetail>(key);
        queryClient.setQueryData<ServerDetail>(key, (d) => (d ? { ...d, channels: next } : d));
        try {
            await api.put(`/api/servers/${serverId}/channels/order`, {
                channelIds: next.map((c) => c.id),
            });
        } catch (err) {
            queryClient.setQueryData(key, previous);
            flash(errorMessage(err), 'error');
        }
    };

    return { sensors, onDragEnd };
}
