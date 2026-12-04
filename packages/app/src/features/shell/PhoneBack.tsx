import { strings } from '@petal/strings';
import { PHONE, useMediaQuery } from '#app/lib/media';

export function PhoneBack({ to, onBack }: { to: string; onBack(): void }) {
    const phone = useMediaQuery(PHONE);
    if (!phone) return null;
    return (
        <button
            type="button"
            aria-label={strings.shell.back(to)}
            onClick={onBack}
            className="-my-2 -ml-[1.5ch] grid h-[44px] w-[44px] shrink-0 place-items-center self-center text-lg text-accent outline-none focus-visible:bg-select"
        >
            <span aria-hidden>‹</span>
        </button>
    );
}
