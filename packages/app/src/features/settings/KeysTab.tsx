import { strings } from '@petal/strings';
import { Check } from '@petal/ui';
import { prefs, updatePrefs } from '#app/lib/prefs';
import { Content, rich } from '#app/lib/rich';
import { Section } from './Section';

const s = strings.settings;

export function KeysTab() {
    const p = prefs.use();
    return (
        <Section title={s.keys.title} className="flex flex-col gap-1">
            <Check checked={p.vimKeys} onChange={(vimKeys) => updatePrefs({ vimKeys })}>
                {s.keys.vim}{' '}
                <span className="text-dim">
                    ·{' '}
                    {rich(s.keys.vimNote, {
                        jk: <Content>j/k</Content>,
                        ends: <Content>gg/G</Content>,
                        modes: <Content>NORMAL/INSERT</Content>,
                    })}
                </span>
            </Check>
            <p className="text-dim">{s.keys.help}</p>
        </Section>
    );
}
