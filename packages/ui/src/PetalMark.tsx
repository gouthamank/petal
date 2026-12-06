import { cn } from './cn';

const PETAL = 'M0 -9 L-7.5 -24 L-3.5 -34 L0 -30 L3.5 -34 L7.5 -24 Z';
// The bottom petal tips end at 34·cos 36°; the caret sits 11 below them, 40 wide, as in the app icon.
const CARET_Y = 34 * Math.cos(Math.PI / 5) + 11;

// The bloom and caret from the app icon, sized to the text around it.
export function PetalMark({ className }: { className?: string }) {
    return (
        <svg
            aria-hidden
            viewBox="-36 -36 72 82"
            className={cn('inline-block h-[1.45em] w-[1.27em] align-[-0.42em]', className)}
        >
            <g className="fill-accent">
                {[0, 72, 144, 216, 288].map((a) => (
                    <path key={a} d={PETAL} transform={`rotate(${a})`} />
                ))}
            </g>
            <rect x={-20} y={CARET_Y} width={40} height={7} rx={1.5} className="fill-fg" />
        </svg>
    );
}
