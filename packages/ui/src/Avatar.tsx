import { useState } from 'react';
import { cn } from './cn';

export interface AvatarProps {
    name: string;
    src?: string | null;
    size?: number;
    className?: string;
}

export function Avatar({ name, src, size = 36, className }: AvatarProps) {
    const [failed, setFailed] = useState(false);
    const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join('');
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-medium text-accent',
                className,
            )}
            style={{ width: size, height: size, fontSize: size * 0.38 }}
        >
            {src && !failed ? (
                <img
                    src={src}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setFailed(true)}
                />
            ) : (
                initials || '?'
            )}
        </span>
    );
}
