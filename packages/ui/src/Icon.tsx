import { useId, type CSSProperties } from 'react';
import {
    Activity,
    Check,
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    Headphones,
    Link,
    Mail,
    MessageSquare,
    Mic,
    MonitorUp,
    Phone,
    PhoneOff,
    Share,
    TextSelect,
    Video,
    X,
} from 'lucide-react';
import { cn } from './cn';

// Drawn where Unicode falls short: no mic or camera glyph, and ✓ ✗ sit outside the bundled font subsets.
const icons = {
    mic: Mic,
    headphones: Headphones,
    camera: Video,
    screen: MonitorUp,
    link: Link,
    inspect: Activity,
    leave: PhoneOff,
    call: Phone,
    message: MessageSquare,
    check: Check,
    cross: X,
    select: TextSelect,
    eye: Eye,
    hidden: EyeOff,
    mail: Mail,
    share: Share,
    download: Download,
    external: ExternalLink,
};

export type IconName = keyof typeof icons;

const STROKE = 1.75;

// A transition rather than a keyframe, so the slash animates both ways but a fresh mount stays still.
function slash(off: boolean): CSSProperties {
    return off
        ? {
              strokeDasharray: 1,
              strokeDashoffset: 0,
              opacity: 1,
              transition: 'stroke-dashoffset 280ms cubic-bezier(0.4, 0, 0.2, 1)',
          }
        : {
              strokeDasharray: 1,
              strokeDashoffset: 1,
              opacity: 0,
              // A round cap leaves a dot at the start, so it fades once the line has retracted.
              transition:
                  'stroke-dashoffset 220ms cubic-bezier(0.4, 0, 0.2, 1), opacity 0s linear 220ms',
          };
}

function Struck({ name, off, className }: { name: IconName; off: boolean; className: string }) {
    const id = useId();
    const Svg = icons[name];
    return (
        <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={STROKE}
            strokeLinecap="round"
            className={className}
        >
            <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                <rect width="24" height="24" fill="white" />
                <line
                    x1="2"
                    y1="2"
                    x2="22"
                    y2="22"
                    pathLength={1}
                    stroke="black"
                    strokeWidth={5}
                    className="motion-reduce:!transition-none"
                    style={slash(off)}
                />
            </mask>
            <g mask={`url(#${id})`}>
                <Svg width={24} height={24} strokeWidth={STROKE} />
            </g>
            <line
                x1="2"
                y1="2"
                x2="22"
                y2="22"
                pathLength={1}
                className="motion-reduce:!transition-none"
                style={slash(off)}
            />
        </svg>
    );
}

export function Icon({
    name,
    off,
    label,
    boxed = false,
    large = false,
    className,
}: {
    name: IconName;
    // Set for anything that switches off (mic, headphones), so the slash can draw in and out.
    off?: boolean;
    // Without a label the icon is decoration and hidden from screen readers.
    label?: string;
    // A moderator's version of a state: the same icon in a thin box, readable without colour.
    boxed?: boolean;
    // A touch bigger than the text, for icon-only buttons.
    large?: boolean;
    className?: string;
}) {
    const Svg = icons[name];
    const size = cn(
        'block shrink-0',
        boxed ? 'size-[0.85em]' : large ? 'size-[1.15em]' : 'size-[1em]',
    );
    const svg =
        off === undefined ? (
            <Svg aria-hidden strokeWidth={STROKE} className={size} />
        ) : (
            <Struck name={name} off={off} className={size} />
        );
    const a11y = label
        ? { role: 'img', 'aria-label': label, title: label }
        : { 'aria-hidden': true };
    // One line tall and top-aligned, so the icon centres on the line like the text and brackets beside it.
    return (
        <span
            {...a11y}
            className={cn('inline-flex h-[1lh] shrink-0 items-center align-top', className)}
        >
            {boxed ? (
                <span className="grid place-items-center rounded-[3px] border border-current p-px">
                    {svg}
                </span>
            ) : (
                svg
            )}
        </span>
    );
}
