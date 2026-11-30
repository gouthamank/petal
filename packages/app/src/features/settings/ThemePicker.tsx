import { Choice, cn, Field } from '@petal/ui';
import { activeScheme, prefs, updatePrefs } from '#app/lib/prefs';
import { themes, type Scheme } from '#app/lib/themes';

function ThemeRow({ scheme }: { scheme: Scheme }) {
    const p = prefs.use();
    const live = activeScheme.use() === scheme;
    const unused = p.themeMode !== 'system' && p.themeMode !== scheme;
    return (
        <Field
            label={`${scheme} theme`}
            hint={
                unused
                    ? `used when you switch to ${scheme}, or follow a ${scheme} system`
                    : live
                      ? 'in use now'
                      : `used when your system is ${scheme}`
            }
        >
            <div className={cn('transition-opacity', unused && 'opacity-55')}>
                <Choice
                    label={`${scheme} theme`}
                    value={scheme === 'dark' ? p.darkTheme : p.lightTheme}
                    onChange={(id) =>
                        updatePrefs(scheme === 'dark' ? { darkTheme: id } : { lightTheme: id })
                    }
                    options={themes
                        .filter((t) => t.scheme === scheme)
                        .map((t) => ({ value: t.id, label: t.label }))}
                />
            </div>
        </Field>
    );
}

export function ThemePicker() {
    const p = prefs.use();
    return (
        <>
            <Field label="mode">
                <Choice
                    label="Theme mode"
                    value={p.themeMode}
                    onChange={(themeMode) => updatePrefs({ themeMode })}
                    options={[
                        { value: 'system', label: 'follow system' },
                        { value: 'dark', label: 'always dark' },
                        { value: 'light', label: 'always light' },
                    ]}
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
