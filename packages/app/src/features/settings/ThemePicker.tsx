import { Choice, cn, Field } from '@petal/ui';
import { strings } from '@petal/strings';
import { activeScheme, prefs, updatePrefs } from '#app/lib/prefs';
import { themes, type Scheme } from '#app/lib/themes';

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
            <div className={cn('transition-opacity', unused && 'opacity-55')}>
                <Choice
                    label={s.schemeTheme[scheme]}
                    value={scheme === 'dark' ? p.darkTheme : p.lightTheme}
                    onChange={(id) =>
                        updatePrefs(scheme === 'dark' ? { darkTheme: id } : { lightTheme: id })
                    }
                    options={themes
                        .filter((t) => t.scheme === scheme)
                        .map((t) => ({ value: t.id, label: s.names[t.id] }))}
                />
            </div>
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
