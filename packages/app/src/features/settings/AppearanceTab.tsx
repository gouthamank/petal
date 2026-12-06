import { strings } from '@petal/strings';
import { Check, Choice, Field, Select } from '@petal/ui';
import { fonts, prefs, updatePrefs } from '#app/lib/prefs';
import { MessageLayoutPicker } from './MessageLayoutPicker';
import { StylePicker } from './StylePicker';
import { ThemePicker } from './ThemePicker';
import { Section } from './Section';

const s = strings.settings;

export function AppearanceTab() {
    const p = prefs.use();
    return (
        <>
            <Section title={s.theme.title} className="flex flex-col gap-4">
                {import.meta.env.DEV && <StylePicker />}
                <ThemePicker />
            </Section>
            <AppearanceBox />
            <Section title={s.messages.title} className="flex flex-col gap-3">
                <p className="text-dim">{s.messages.intro}</p>
                <Check
                    checked={p.imagePreviews}
                    onChange={(imagePreviews) => updatePrefs({ imagePreviews })}
                >
                    {s.messages.imagePreviews}
                </Check>
                <MessageLayoutPicker />
            </Section>
        </>
    );
}

function AppearanceBox() {
    const p = prefs.use();
    return (
        <Section title={s.text.title} className="flex flex-col gap-3">
            <Field label={s.text.density}>
                <Choice
                    label={s.text.density}
                    value={p.density}
                    onChange={(density) => updatePrefs({ density })}
                    options={(['cozy', 'compact', 'dense'] as const).map((value) => ({
                        value,
                        label: s.text.densities[value],
                    }))}
                />
            </Field>
            {p.skin === 'tui' && (
                <Field label={s.text.font}>
                    <Select
                        label={s.text.font}
                        value={p.font}
                        onValueChange={(font) => updatePrefs({ font })}
                        options={fonts.map((value) => ({
                            value,
                            label: s.text.fonts[value],
                            style: { fontFamily: `var(--font-${value})` },
                        }))}
                    />
                </Field>
            )}
        </Section>
    );
}
