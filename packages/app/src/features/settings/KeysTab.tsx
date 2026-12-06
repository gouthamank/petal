import { strings } from '@petal/strings';
import { KeysList } from '#app/features/shell/KeysHelp';
import { Section } from './Section';

const s = strings.settings;

export function KeysTab() {
    return (
        <Section title={s.keys.title} className="flex flex-col gap-3">
            <p className="text-dim">{s.keys.help}</p>
            <KeysList />
        </Section>
    );
}
