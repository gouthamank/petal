import { cn } from './cn';

export interface ChoiceOption<T extends string> {
    value: T;
    label: string;
}

export function Choice<T extends string>({
    value,
    onChange,
    options,
    label,
}: {
    value: T;
    onChange(value: NoInfer<T>): void;
    options: ChoiceOption<NoInfer<T>>[];
    label: string;
}) {
    return (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-x-[3ch] gap-y-1">
            {options.map((o) => {
                const on = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            'petal-radio outline-none hover:text-fg focus-visible:text-accent',
                            on ? 'text-fg' : 'text-dim',
                        )}
                    >
                        <span aria-hidden className={cn('tui-only', on && 'text-accent')}>
                            {on ? '(•)' : '( )'}
                        </span>{' '}
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}
