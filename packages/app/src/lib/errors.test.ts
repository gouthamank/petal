import { expect, it } from 'vitest';
import { strings } from '@petal/strings';
import { mediaErrorText } from '#app/voice/mic';
import { ApiError } from './api';
import { AckFailure, errorMessage } from './errors';

const media = (name: string) => new DOMException('raw browser text', name);
const v = strings.voice.errors;

it('passes on what the server wrote for people, and words the rest itself', () => {
    expect(errorMessage(new AckFailure('FORBIDDEN', 'You cannot delete this message'))).toBe(
        'You cannot delete this message',
    );
    expect(errorMessage({ code: 'CONFLICT', message: 'Slow down, you just nudged' })).toBe(
        'Slow down, you just nudged',
    );
    expect(errorMessage(new ApiError(0, 'NETWORK', 'Failed to fetch'))).toBe(
        strings.ui.errors.network,
    );
    expect(errorMessage(new AckFailure('INTERNAL', 'Internal error'))).toBe(
        strings.ui.errors.internal,
    );
    expect(errorMessage(new AckFailure('RATE_LIMITED', 'Slow down'))).toBe(
        strings.shell.rateLimited,
    );
    expect(errorMessage(new Error('operation has timed out'))).toBe(strings.ui.errors.timeout);
});

it('never shows a browser or library message', () => {
    expect(errorMessage(new TypeError('Cannot read properties of undefined'))).toBe(
        strings.ui.errorFallback,
    );
    expect(errorMessage(media('OverconstrainedError'), 'fallback')).toBe('fallback');
});

it('says what went wrong with a device', () => {
    expect(mediaErrorText(media('NotAllowedError'), 'mic')).toBe(v.micBlocked);
    expect(mediaErrorText(media('NotFoundError'), 'mic')).toBe(v.micMissing);
    expect(mediaErrorText(media('NotReadableError'), 'camera')).toBe(v.cameraBusy);
    expect(mediaErrorText(media('AbortError'), 'camera')).toBe(v.cameraFailed);
    expect(mediaErrorText(media('NotReadableError'), 'screen')).toBe(v.screenFailed);
    // Closing the share picker is a choice, not a failure.
    expect(mediaErrorText(media('NotAllowedError'), 'screen')).toBeNull();
});
