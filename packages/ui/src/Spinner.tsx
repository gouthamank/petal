import { useEffect, useState } from 'react';
import { cn } from './cn';

const frames = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

export function Spinner({ className }: { className?: string }) {
    const [i, setI] = useState(0);
    useEffect(() => {
        const t = setInterval(() => setI((n) => (n + 1) % frames.length), 90);
        return () => clearInterval(t);
    }, []);
    return (
        <span className={cn('inline-block w-[1ch] text-accent', className)} aria-hidden>
            {frames[i]}
        </span>
    );
}
