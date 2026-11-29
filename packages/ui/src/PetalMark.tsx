import { cn } from './cn';

export function PetalMark({ className }: { className?: string }) {
    return (
        <span className={cn('text-accent', className)} aria-hidden>
            ✿
        </span>
    );
}
