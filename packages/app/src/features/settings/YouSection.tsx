import { useRouter } from '@tanstack/react-router';
import { presenceGlyph } from '@petal/protocol';
import { strings } from '@petal/strings';
import { Avatar, cn, Icon } from '@petal/ui';
import { presenceTone } from '#app/lib/presence';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { signOut } from '#app/lib/session';
import { shown, statusOptions, useStatusControls } from '#app/features/dms/StatusMenu';

const s = strings.settings;
const sm = strings.dms.statusMenu;

const row =
    'flex min-h-[48px] w-full items-center gap-[1.5ch] px-[1.5ch] text-left outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select';

// The top of settings on a phone: who you are and your status, before the sections.
export function YouSection({ onProfile }: { onProfile(): void }) {
    const { api } = useServices();
    const { me, set, edit, editor } = useStatusControls();
    const tone = presenceTone[shown(me.status)];
    return (
        <>
            <button
                type="button"
                onClick={onProfile}
                className="flex w-full items-center gap-[1.5ch] px-[2ch] py-3 text-left outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select"
            >
                <span className="relative shrink-0">
                    <Avatar
                        name={me.name}
                        src={api.assetUrl(me.image)}
                        size={64}
                        className="text-2xl font-bold"
                    />
                    <span
                        aria-hidden
                        className={cn(
                            'absolute -right-1 -bottom-1 rounded-full bg-bg px-0.5 leading-none',
                            tone,
                        )}
                    >
                        {presenceGlyph[shown(me.status)]}
                    </span>
                </span>
                <span className="min-w-0 flex-1 leading-snug">
                    <b className="petal-content block truncate text-accent">{me.name}</b>
                    <span className="petal-content block truncate text-[0.9em] text-dim">
                        @{me.username}
                    </span>
                    {me.statusText && (
                        <span className="petal-content block truncate text-[0.9em]">
                            {me.statusText}
                        </span>
                    )}
                </span>
                <span aria-hidden className="text-dim">
                    ›
                </span>
            </button>
            <h2 className="mt-2 px-[2ch] pb-1.5 text-[0.9em] text-dim">{s.status}</h2>
            <div
                role="radiogroup"
                aria-label={s.status}
                className="mx-[2ch] divide-y divide-line overflow-hidden rounded-box border border-line"
            >
                {statusOptions.map((o) => (
                    <button
                        key={o.status}
                        type="button"
                        role="radio"
                        aria-checked={me.status === o.status}
                        onClick={() => void set({ status: o.status })}
                        className={row}
                    >
                        <span
                            aria-hidden
                            className={cn('w-[2ch] text-center', presenceTone[shown(o.status)])}
                        >
                            {presenceGlyph[shown(o.status)]}
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block">{o.label}</span>
                            {o.hint && (
                                <span className="block text-[0.85em] text-dim">{o.hint}</span>
                            )}
                        </span>
                        {me.status === o.status && (
                            <span aria-hidden className="font-bold text-accent">
                                <Icon name="check" />
                            </span>
                        )}
                    </button>
                ))}
            </div>
            <div className="mx-[2ch] mt-2.5 divide-y divide-line overflow-hidden rounded-box border border-line">
                <button type="button" onClick={edit} className={row}>
                    <span aria-hidden className="w-[2ch] text-center text-accent">
                        ✎
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                        {me.statusText ? <Content>{me.statusText}</Content> : sm.setText}
                    </span>
                    <span aria-hidden className="text-dim">
                        ›
                    </span>
                </button>
                {me.statusText && (
                    <button
                        type="button"
                        onClick={() => void set({ status: me.status, text: null })}
                        className={row}
                    >
                        <span aria-hidden className="w-[2ch] text-center text-dim">
                            <Icon name="cross" />
                        </span>
                        <span className="flex-1">{sm.clearText}</span>
                    </button>
                )}
            </div>
            {editor}
        </>
    );
}

export function SignOutRow() {
    const services = useServices();
    const router = useRouter();
    return (
        <div className="mx-[2ch] mt-4 overflow-hidden rounded-box border border-line">
            <button
                type="button"
                onClick={() => void signOut(services, router)}
                className={cn(row, 'text-err')}
            >
                <span aria-hidden className="w-[2ch] text-center">
                    ←
                </span>
                {s.account.signOut}
            </button>
        </div>
    );
}
