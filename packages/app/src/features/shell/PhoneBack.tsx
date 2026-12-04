import { strings } from '@petal/strings';
import { useNavigate } from '@tanstack/react-router';
import { PHONE, useMediaQuery } from '#app/lib/media';
import { prefs } from '#app/lib/prefs';

export function PhoneBack({ to, onBack }: { to: string; onBack(): void }) {
    const phone = useMediaQuery(PHONE);
    if (!phone) return null;
    return (
        <button
            type="button"
            aria-label={strings.shell.back(to)}
            onClick={onBack}
            className="-my-2 -ml-[1.5ch] grid h-[44px] w-[44px] shrink-0 place-items-center self-center rounded-box text-lg text-accent outline-none hover:bg-bg-2 focus-visible:bg-select"
        >
            <span aria-hidden>‹</span>
        </button>
    );
}

// Up to the root list, on whichever tab you last chose there.
export function RootBack() {
    const navigate = useNavigate();
    const tab = prefs.use().rootTab;
    return (
        <PhoneBack to={strings.home.phone.tabs[tab]} onBack={() => void navigate({ to: '/' })} />
    );
}
