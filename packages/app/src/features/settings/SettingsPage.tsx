import { useState } from 'react';
import { strings } from '@petal/strings';
import { cn, Kbd, Screen } from '@petal/ui';
import { activeRowClass, rowClass } from '#app/features/nav/NavPane';
import { settingsTabs, type SettingsTab } from '#app/router';
import { useSettingsLayer } from '#app/lib/settings';
import { NO_KEYS, PHONE, useMediaQuery } from '#app/lib/media';
import { AboutTab } from './AboutTab';
import { AppearanceTab } from './AppearanceTab';
import { KeysTab } from './KeysTab';
import { NotificationsTab } from './NotificationsTab';
import { PrivacyTab } from './PrivacyTab';
import { ProfileTab } from './ProfileTab';
import { VoiceTab } from './VoiceTab';

const s = strings.settings;

const glyphs: Record<SettingsTab, string> = {
    profile: '@',
    appearance: '◐',
    voice: '♪',
    notifications: '!',
    privacy: '◎',
    keys: '⌨',
    about: 'i',
};

function TabContent({ tab }: { tab: SettingsTab }) {
    switch (tab) {
        case 'profile':
            return <ProfileTab />;
        case 'appearance':
            return <AppearanceTab />;
        case 'voice':
            return <VoiceTab />;
        case 'notifications':
            return <NotificationsTab />;
        case 'privacy':
            return <PrivacyTab />;
        case 'keys':
            return <KeysTab />;
        case 'about':
            return <AboutTab />;
    }
}

export function SettingsLayer() {
    const { tab, select, close } = useSettingsLayer();
    return (
        <Screen
            open={!!tab}
            onOpenChange={(open) => !open && close()}
            title={s.title}
            initialFocus={() => document.getElementById(`settings-tab-${tab}`)}
        >
            {tab && <SettingsBody tab={tab} select={select} close={close} />}
        </Screen>
    );
}

function SettingsBody({
    tab,
    select,
    close,
}: {
    tab: SettingsTab;
    select(tab: SettingsTab): void;
    close(): void;
}) {
    const phone = useMediaQuery(PHONE);
    const touch = useMediaQuery(NO_KEYS);
    const tabs = settingsTabs.filter((t) => !(touch && t === 'keys'));
    // Phones show one level at a time; opening on the default tab means "show me settings", so start at the list.
    const [listing, setListing] = useState(tab === 'profile');
    const showList = !phone || listing;
    const showPanel = !phone || !listing;
    const closeButton = (
        <button
            type="button"
            onClick={close}
            aria-label={`${strings.common.close} ${strings.common.keys.esc}`}
            className="petal-screen-close-btn relative text-dim outline-none hover:text-fg focus-visible:text-accent"
        >
            <span className="tui-only">
                <span aria-hidden>✕ </span>
                <Kbd>{strings.common.keys.esc}</Kbd>
            </span>
            <span aria-hidden className="skin-only">
                ✕
            </span>
        </button>
    );
    return (
        <main className="flex min-w-0 flex-1 overflow-hidden">
            {showList && (
                <div
                    className={cn(
                        'petal-sidebar shrink-0 py-3',
                        phone ? 'flex-1 animate-view-in' : 'w-[24ch] border-r border-line',
                    )}
                >
                    <div className="flex items-center justify-between px-[1ch] pb-3">
                        <h1 className="petal-screen-heading font-bold">
                            <span className="text-accent">⚙</span> {s.title}
                        </h1>
                        {phone && <span className="pr-[1ch]">{closeButton}</span>}
                    </div>
                    <div
                        role="tablist"
                        aria-orientation="vertical"
                        aria-label={s.sections}
                        className="petal-sidebar-body"
                    >
                        {tabs.map((t) => (
                            <button
                                key={t}
                                type="button"
                                role="tab"
                                id={`settings-tab-${t}`}
                                aria-selected={t === tab}
                                aria-controls="settings-panel"
                                onClick={() => {
                                    select(t);
                                    setListing(false);
                                }}
                                className={cn(
                                    rowClass,
                                    'w-full',
                                    phone ? 'min-h-[48px]' : t === tab && activeRowClass,
                                )}
                            >
                                <span aria-hidden className="w-[1ch] text-accent">
                                    {glyphs[t]}
                                </span>
                                <span className="flex-1 text-left">{s.tabs[t]}</span>
                                {phone && (
                                    <span aria-hidden className="text-dim">
                                        ›
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {showPanel && (
                <div
                    role="tabpanel"
                    id="settings-panel"
                    aria-labelledby={`settings-tab-${tab}`}
                    className="flex min-w-0 flex-1 flex-col overflow-y-auto"
                >
                    {phone ? (
                        <div className="sticky top-0 z-10 flex items-center gap-[2ch] border-b border-line bg-bg px-[2ch] py-3">
                            <button
                                type="button"
                                onClick={() => setListing(true)}
                                aria-label={s.back}
                                className="text-accent outline-none focus-visible:text-fg"
                            >
                                ‹
                            </button>
                            <span className="flex-1 font-bold">{s.tabs[tab]}</span>
                            {closeButton}
                        </div>
                    ) : (
                        <div className="petal-screen-close absolute top-3 right-[2ch] z-10">
                            {closeButton}
                        </div>
                    )}
                    <div
                        key={tab}
                        className={cn(
                            'mx-auto flex w-full max-w-[84ch] animate-view-in flex-col gap-7',
                            phone ? 'px-[2ch] py-5' : 'px-[3ch] py-8',
                        )}
                    >
                        <TabContent tab={tab} />
                    </div>
                </div>
            )}
        </main>
    );
}
