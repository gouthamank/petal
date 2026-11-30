import { useState } from 'react';
import { cn } from './cn';

export interface AvatarProps {
    name: string;
    src?: string | null;
    size?: number;
    className?: string;
}

export function Avatar({ name, src, size = 20, className }: AvatarProps) {
    const [failed, setFailed] = useState(false);
    const initial = [...name.trim()][0]?.toUpperCase() ?? '?';
    return (
        <span
            className={cn(
                'petal-avatar petal-content inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[3px] bg-bg-3 text-dim',
                className,
            )}
            style={{ width: size, height: size, fontSize: Math.max(10, size * 0.5) }}
            aria-hidden
        >
            {src && !failed ? (
                <img
                    src={src}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setFailed(true)}
                />
            ) : (
                initial
            )}
        </span>
    );
}
