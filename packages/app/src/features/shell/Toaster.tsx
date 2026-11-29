import { X } from 'lucide-react';
import { cn } from '@petal/ui';
import { dismiss, useToasts } from '../../lib/toast';

export function Toaster() {
    const toasts = useToasts();
    return (
        <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
            {toasts.map((t) => (
                <div
                    key={t.id}
                    role="status"
                    className={cn(
                        'pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg',
                        'animate-[fade-in_150ms_ease-out] bg-surface',
                        t.tone === 'error'
                            ? 'border-danger/40 text-danger'
                            : 'border-line text-ink',
                    )}
                >
                    {t.text}
                    <button
                        type="button"
                        onClick={() => dismiss(t.id)}
                        aria-label="Dismiss"
                        className="text-muted"
                    >
                        <X size={14} />
                    </button>
                </div>
            ))}
        </div>
    );
}
