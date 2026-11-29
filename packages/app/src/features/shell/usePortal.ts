import { useRouterState } from '@tanstack/react-router';

// The section the user is in; switching sections gets the larger transition.
// Uses the resolved location so the animation plays on the new page, not the one being left.
export function usePortal(): string {
    return useRouterState({
        select: (s) => {
            const path = (s.resolvedLocation ?? s.location).pathname;
            const server = path.match(/^\/servers\/([^/]+)/)?.[1];
            if (server) return `server:${server}`;
            if (path.startsWith('/dm/')) return 'direct';
            if (path.startsWith('/settings')) return 'settings';
            return 'home';
        },
    });
}
