export function PetalMark({ size = 40 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
            {[0, 72, 144, 216, 288].map((deg) => (
                <ellipse
                    key={deg}
                    cx="20"
                    cy="11"
                    rx="6"
                    ry="10"
                    transform={`rotate(${deg} 20 20)`}
                    className="fill-accent"
                    opacity="0.55"
                />
            ))}
            <circle cx="20" cy="20" r="4" className="fill-accent" />
        </svg>
    );
}
