import { Fragment, useState, type ReactElement, type ReactNode } from 'react';
import { cn } from './cn';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from './Menu';
import { Sheet } from './Sheet';
import { useSheet } from './useSheet';

export interface Action {
    key: string;
    label: ReactNode;
    icon?: ReactNode;
    hint?: ReactNode;
    tone?: 'default' | 'danger';
    onSelect(): void;
}

export interface ActionSheetProps {
    open: boolean;
    onOpenChange(open: boolean): void;
    title: ReactNode;
    groups: Action[][];
    trigger?: ReactNode;
    // Shown above the actions, such as a row of quick reactions.
    children?: ReactNode;
}

const nonEmpty = (groups: Action[][]) => groups.filter((g) => g.length > 0);

export function ActionSheet({
    open,
    onOpenChange,
    title,
    groups,
    trigger,
    children,
}: ActionSheetProps) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange} title={title} trigger={trigger}>
            {children}
            <div role="menu" className="flex flex-col pb-1">
                {nonEmpty(groups).map((group, i) => (
                    <Fragment key={group[0]!.key}>
                        {i > 0 && <div role="separator" className="my-1 h-px bg-line" />}
                        {group.map((a) => (
                            <button
                                key={a.key}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    onOpenChange(false);
                                    a.onSelect();
                                }}
                                className={cn(
                                    'flex min-h-[48px] items-center gap-[1.5ch] px-[2ch] text-left outline-none hover:bg-bg-2 active:bg-select focus-visible:bg-select',
                                    a.tone === 'danger' ? 'text-err' : 'text-fg',
                                )}
                            >
                                {a.icon !== undefined && (
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'w-[2ch] shrink-0 text-center',
                                            a.tone === 'danger' ? 'text-err' : 'text-accent',
                                        )}
                                    >
                                        {a.icon}
                                    </span>
                                )}
                                <span className="min-w-0 flex-1 truncate">{a.label}</span>
                                {a.hint && <span className="shrink-0 text-dim">{a.hint}</span>}
                            </button>
                        ))}
                    </Fragment>
                ))}
            </div>
        </Sheet>
    );
}

// A dropdown on desktop and a bottom sheet on touch or narrow screens, from one list of actions.
export function ActionMenu({
    trigger,
    title,
    groups,
    align = 'end',
    children,
}: {
    trigger: ReactElement;
    title: ReactNode;
    groups: Action[][];
    align?: 'start' | 'center' | 'end';
    // Shown above the actions, like a volume slider.
    children?: ReactNode;
}) {
    const sheet = useSheet();
    const [open, setOpen] = useState(false);
    if (sheet) {
        return (
            <ActionSheet
                open={open}
                onOpenChange={setOpen}
                title={title}
                groups={groups}
                trigger={trigger}
            >
                {children}
            </ActionSheet>
        );
    }
    return (
        <Menu>
            <MenuTrigger asChild>{trigger}</MenuTrigger>
            <MenuContent align={align}>
                {children}
                {nonEmpty(groups).map((group, i) => (
                    <Fragment key={group[0]!.key}>
                        {(i > 0 || !!children) && <MenuSeparator />}
                        {group.map((a) => (
                            <MenuItem key={a.key} icon={a.icon} tone={a.tone} onSelect={a.onSelect}>
                                {a.label}
                                {a.hint && (
                                    <span className="ml-auto pl-[2ch] text-dim">{a.hint}</span>
                                )}
                            </MenuItem>
                        ))}
                    </Fragment>
                ))}
            </MenuContent>
        </Menu>
    );
}
