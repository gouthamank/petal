import { useEffect, type RefObject } from 'react';
import { watchSpeaking } from '#app/voice/levels';

// Toggles data-speaking on the element directly; it can change every frame and must not re-render React.
export function useSpeaking(
    ref: RefObject<HTMLElement | null>,
    userId: string,
    { muted = false, self = false }: { muted?: boolean; self?: boolean } = {},
) {
    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        node.removeAttribute('data-speaking');
        if (muted) return;
        return watchSpeaking(
            userId,
            (speaking) => node.toggleAttribute('data-speaking', speaking),
            self,
        );
    }, [ref, userId, muted, self]);
}
