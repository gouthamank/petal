import { cn } from './cn';

export function Tabs<T extends string>({
    value,
    onChange,
    tabs,
}: {
    value: T;
    onChange(value: NoInfer<T>): void;
    tabs: Array<{ value: NoInfer<T>; label: string }>;
}) {
    return (
        <div role="tablist" className="petal-tabs flex flex-wrap gap-x-[1ch]">
            {tabs.map((t) => (
                <button
                    key={t.value}
                    type="button"
                    role="tab"
                    aria-selected={t.value === value}
                    onClick={() => onChange(t.value)}
                    className={cn(
                        'petal-tab px-[1ch] outline-none',
                        t.value === value
                            ? 'bg-accent text-accent-ink'
                            : 'text-dim hover:text-fg focus-visible:text-accent',
                    )}
                >
                    {t.label}
                </button>
            ))}
        </div>
    );
}
