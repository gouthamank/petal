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
    disabled,
}: {
    value: T;
    onChange(value: NoInfer<T>): void;
    options: ChoiceOption<NoInfer<T>>[];
    label: string;
    disabled?: boolean;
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
                        disabled={disabled}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            'petal-radio outline-none hover:text-fg focus-visible:text-accent disabled:pointer-events-none disabled:opacity-50',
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
