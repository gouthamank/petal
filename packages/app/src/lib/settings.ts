import { useNavigate, useSearch } from '@tanstack/react-router';
import type { SettingsTab } from '#app/router';

export function useSettingsLayer() {
    const navigate = useNavigate();
    const tab = useSearch({ strict: false }).settings;
    const go = (settings: SettingsTab | undefined, replace = false) =>
        void navigate({ to: '.', search: (prev) => ({ ...prev, settings }), replace });
    return {
        tab,
        open: (next: SettingsTab = 'profile') => go(next),
        select: (next: SettingsTab) => go(next, true),
        close: () => go(undefined),
    };
}
