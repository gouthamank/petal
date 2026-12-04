import { cn } from './cn';
import { usePhone } from './useSheet';
import { Icon } from './Icon';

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
    const phone = usePhone();
    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={cn(
                phone
                    ? 'flex flex-col divide-y divide-line overflow-hidden rounded-box border border-line'
                    : 'flex flex-wrap gap-x-[3ch] gap-y-1',
            )}
        >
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
                            phone &&
                                'flex min-h-[48px] items-center px-[1.5ch] text-left hover:bg-bg-2 active:bg-select',
                        )}
                    >
                        {phone ? (
                            <>
                                <span className="flex-1">{o.label}</span>
                                {on && (
                                    <span aria-hidden className="font-bold text-accent">
                                        <Icon name="check" />
                                    </span>
                                )}
                            </>
                        ) : (
                            <>
                                <span aria-hidden className={cn('tui-only', on && 'text-accent')}>
                                    {on ? '(•)' : '( )'}
                                </span>{' '}
                                {o.label}
                            </>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
