import { useState } from 'react';
import { strings } from '@petal/strings';
import { cn, Icon, Kbd, Screen } from '@petal/ui';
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
import { SignOutRow, YouSection } from './YouSection';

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
                <Icon name="cross" /> <Kbd>{strings.common.keys.esc}</Kbd>
            </span>
            <span aria-hidden className="skin-only">
                <Icon name="cross" />
            </span>
        </button>
    );
    return (
        <main className="flex min-w-0 flex-1 overflow-hidden">
            {showList && (
                <div
                    className={cn(
                        'petal-sidebar shrink-0',
                        phone
                            ? 'flex-1 animate-view-in overflow-y-auto pb-6'
                            : 'w-[24ch] border-r border-line py-3',
                    )}
                >
                    {phone ? (
                        <>
                            <div className="sticky top-0 z-10 flex min-h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                                <button
                                    type="button"
                                    onClick={close}
                                    aria-label={s.close}
                                    className="-ml-[1.5ch] grid h-[44px] w-[44px] place-items-center rounded-box text-lg text-accent outline-none hover:bg-bg-2 focus-visible:text-fg"
                                >
                                    <span aria-hidden>‹</span>
                                </button>
                                <h1 className="petal-screen-heading font-bold">{s.you}</h1>
                            </div>
                            <YouSection
                                onProfile={() => {
                                    select('profile');
                                    setListing(false);
                                }}
                            />
                            <h2 className="mt-4 px-[2ch] pb-1.5 text-[0.9em] text-dim">
                                {s.title}
                            </h2>
                        </>
                    ) : (
                        <div className="flex items-center justify-between px-[1ch] pb-3">
                            <h1 className="petal-screen-heading font-bold">
                                <span className="text-accent">⚙</span> {s.title}
                            </h1>
                        </div>
                    )}
                    <div
                        role="tablist"
                        aria-orientation="vertical"
                        aria-label={s.sections}
                        className={cn(
                            'petal-sidebar-body',
                            phone &&
                                'mx-[2ch] divide-y divide-line overflow-hidden rounded-box border border-line',
                        )}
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
                                    phone
                                        ? 'min-h-[48px] gap-[1.5ch] px-[1.5ch] hover:bg-bg-2 active:bg-select'
                                        : t === tab && activeRowClass,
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
                    {phone && <SignOutRow />}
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
                        <div className="sticky top-0 z-10 flex min-h-[52px] items-center gap-[1ch] border-b border-line bg-bg px-[2ch]">
                            <button
                                type="button"
                                onClick={() => setListing(true)}
                                aria-label={s.back}
                                className="-ml-[1.5ch] grid h-[44px] w-[44px] place-items-center rounded-box text-lg text-accent outline-none hover:bg-bg-2 focus-visible:text-fg"
                            >
                                <span aria-hidden>‹</span>
                            </button>
                            <span className="flex-1 font-bold">{s.tabs[tab]}</span>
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
                            // Phones get full-width, thumb-sized buttons throughout a section.
                            phone
                                ? 'px-[2ch] py-5 [&_.petal-btn]:min-h-[48px] [&_.petal-btn]:w-full'
                                : 'px-[3ch] py-8',
                        )}
                    >
                        <TabContent tab={tab} />
                    </div>
                </div>
            )}
        </main>
    );
}
