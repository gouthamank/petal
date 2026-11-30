import { Choice, Field } from '@petal/ui';
import { prefs, updatePrefs } from '#app/lib/prefs';

export function StylePicker() {
    const p = prefs.use();
    return (
        <Field
            label="style"
            hint={
                p.skin === 'tui'
                    ? 'monospace terminal look, with the colour themes below'
                    : p.skin === 'modern'
                      ? 'clean sans-serif chat look'
                      : 'classic desktop look, after windows xp'
            }
        >
            <Choice
                label="Style"
                value={p.skin}
                onChange={(skin) => updatePrefs({ skin })}
                options={[
                    { value: 'tui', label: 'tui' },
                    { value: 'luna', label: 'luna' },
                    { value: 'modern', label: 'modern' },
                ]}
            />
        </Field>
    );
}
