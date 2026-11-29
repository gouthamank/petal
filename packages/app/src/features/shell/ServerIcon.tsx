import { cn } from '@petal/ui';
import { useServices } from '../../lib/services';

export function initials(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => [...w][0]!.toUpperCase())
        .join('');
}

export function ServerIcon({
    name,
    icon,
    size = 44,
    className,
}: {
    name: string;
    icon: string | null;
    size?: number;
    className?: string;
}) {
    const { api } = useServices();
    const src = api.assetUrl(icon);
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center justify-center overflow-hidden bg-surface font-semibold text-ink',
                className,
            )}
            style={{ width: size, height: size, fontSize: size * 0.34 }}
        >
            {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(name)}
        </span>
    );
}
