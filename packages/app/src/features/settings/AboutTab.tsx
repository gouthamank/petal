import { strings } from '@petal/strings';
import { useState, type ReactNode } from 'react';
import { Button } from '@petal/ui';
import type { UpdateCheck } from '#app/platform/types';
import { links } from '#app/lib/links';
import { Content } from '#app/lib/rich';
import { useServices } from '#app/lib/services';
import { Section } from './Section';

const s = strings.settings;

export function AboutTab() {
    const { platform } = useServices();
    const [result, setResult] = useState<UpdateCheck | 'checking' | null>(null);
    const check = async () => {
        setResult('checking');
        setResult((await platform.updates?.check()) ?? 'disabled');
    };
    const row = (label: string, value: ReactNode) => (
        <>
            <span className="text-dim">{label}</span>
            <span>{value}</span>
        </>
    );
    const kind = s.about.platforms[platform.kind];
    return (
        <>
            <Section title={s.about.title} className="flex flex-col gap-3">
                <p>
                    <b>{s.about.app}</b> <span className="text-dim">· {s.about.tagline}</span>
                </p>
                <div className="grid grid-cols-[14ch_1fr] gap-x-[2ch] gap-y-1">
                    {platform.version
                        ? row(s.about.version, <Content>{platform.version}</Content>)
                        : platform.kind === 'desktop' &&
                          row(s.about.version, s.about.unknownVersion)}
                    {row(
                        s.about.platform,
                        platform.os === 'unknown' ? kind : `${kind} · ${s.about.os[platform.os]}`,
                    )}
                </div>
            </Section>
            {platform.updates && (
                <Section title={s.about.updates} className="flex flex-col items-start gap-2">
                    <Button onClick={() => void check()} disabled={result === 'checking'}>
                        {result === 'checking' ? s.about.checking : s.about.check}
                    </Button>
                    {result && result !== 'checking' && (
                        <p className="text-dim" aria-live="polite">
                            {s.about.results[result]}
                        </p>
                    )}
                </Section>
            )}
            <Section title={s.about.links} className="flex flex-wrap gap-x-[3ch] gap-y-1">
                <Button variant="ghost" onClick={() => platform.openExternal(links.source)}>
                    {s.about.source}
                </Button>
                <Button variant="ghost" onClick={() => platform.openExternal(links.bug)}>
                    {s.about.bug}
                </Button>
            </Section>
        </>
    );
}
