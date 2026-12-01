import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { updatePrefs } from '#app/lib/prefs';
import { keyLabel, usePushToTalk } from './usePushToTalk';

vi.mock('#app/voice/controller', () => ({ pushToTalk: vi.fn() }));
const { pushToTalk } = await import('#app/voice/controller');

function Probe() {
    usePushToTalk();
    return <input aria-label="box" />;
}

afterEach(() => {
    updatePrefs({ pushToTalk: false, pttKey: 'Backquote' });
    vi.mocked(pushToTalk).mockClear();
});

it('transmits only while the key is held, outside text fields', () => {
    updatePrefs({ pushToTalk: true, pttKey: 'KeyV' });
    const { getByLabelText } = render(<Probe />);
    fireEvent.keyDown(window, { code: 'KeyV' });
    expect(pushToTalk).toHaveBeenLastCalledWith(true);
    fireEvent.keyUp(window, { code: 'KeyV' });
    expect(pushToTalk).toHaveBeenLastCalledWith(false);

    vi.mocked(pushToTalk).mockClear();
    getByLabelText('box').focus();
    fireEvent.keyDown(getByLabelText('box'), { code: 'KeyV' });
    expect(pushToTalk).not.toHaveBeenCalledWith(true);

    getByLabelText('box').blur();
    fireEvent.keyDown(window, { code: 'KeyV' });
    act(() => void window.dispatchEvent(new Event('blur')));
    expect(pushToTalk).toHaveBeenLastCalledWith(false);
});

it('does nothing when push to talk is off', () => {
    render(<Probe />);
    fireEvent.keyDown(window, { code: 'Backquote' });
    expect(pushToTalk).not.toHaveBeenCalledWith(true);
});

it('labels keys', () => {
    expect([
        keyLabel('Backquote'),
        keyLabel('KeyV'),
        keyLabel('Digit4'),
        keyLabel('ShiftLeft'),
        keyLabel('BracketLeft'),
        keyLabel('Slash'),
        keyLabel('NumpadAdd'),
        keyLabel('Space'),
        keyLabel('F13'),
    ]).toEqual(['`', 'V', '4', 'Shift', '[', '/', 'Num +', 'Space', 'F13']);
});
