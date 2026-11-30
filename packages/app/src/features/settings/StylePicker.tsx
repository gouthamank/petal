import { Choice, Field } from '@petal/ui';
import { strings } from '@petal/strings';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { skins } from '#app/lib/themes';

const s = strings.settings.theme;

export function StylePicker() {
    const p = prefs.use();
    return (
        <Field label={s.style} hint={s.styleHints[p.skin]}>
            <Choice
                label={s.style}
                value={p.skin}
                onChange={(skin) => updatePrefs({ skin })}
                options={skins.map((value) => ({ value, label: s.styles[value] }))}
            />
        </Field>
    );
}
