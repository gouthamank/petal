import type { CSSProperties } from 'react';
import { Choice, cn, Field, Select } from '@petal/ui';
import { strings } from '@petal/strings';
import { activeScheme, prefs, updatePrefs } from '#app/lib/prefs';
import { themes, type Scheme, type ThemeColors } from '#app/lib/themes';

const themeVars = (c: ThemeColors) =>
    Object.fromEntries(
        Object.entries(c).map(([name, value]) => [`--petal-${name}`, value]),
    ) as CSSProperties;

const s = strings.settings.theme;

function ThemeRow({ scheme }: { scheme: Scheme }) {
    const p = prefs.use();
    const live = activeScheme.use() === scheme;
    const unused = p.themeMode !== 'system' && p.themeMode !== scheme;
    return (
        <Field
            label={s.schemeTheme[scheme]}
            hint={unused ? s.usedWhenSwitched[scheme] : live ? s.inUse : s.usedWhenSystem[scheme]}
        >
            <Select
                label={s.schemeTheme[scheme]}
                className={cn('transition-opacity', unused && 'opacity-55')}
                value={scheme === 'dark' ? p.darkTheme : p.lightTheme}
                onValueChange={(id) =>
                    updatePrefs(scheme === 'dark' ? { darkTheme: id } : { lightTheme: id })
                }
                options={themes
                    .filter((t) => t.scheme === scheme)
                    .map((t) => ({
                        value: t.id,
                        label: (
                            <span className="inline-flex items-center gap-[1ch]">
                                <span
                                    aria-hidden
                                    className="inline-block size-[0.8em] rounded-[2px]"
                                    // The accent is Petal pink in nearly every theme; the selection tint is what sets each apart.
                                    style={{
                                        background: t.colors.select,
                                        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${t.colors.fg} 35%, transparent)`,
                                    }}
                                />
                                {s.names[t.id]}
                            </span>
                        ),
                        // The row redefines the colour tokens, so its text, highlight and ● draw in that theme.
                        style: themeVars(t.colors),
                        className: 'bg-bg',
                    }))}
            />
        </Field>
    );
}

export function ThemePicker() {
    const p = prefs.use();
    return (
        <>
            <Field label={s.mode}>
                <Choice
                    label={s.modeLabel}
                    value={p.themeMode}
                    onChange={(themeMode) => updatePrefs({ themeMode })}
                    options={(['system', 'dark', 'light'] as const).map((value) => ({
                        value,
                        label: s.modes[value],
                    }))}
                />
            </Field>
            {p.skin === 'tui' && (
                <>
                    <ThemeRow scheme="dark" />
                    <ThemeRow scheme="light" />
                </>
            )}
        </>
    );
}
