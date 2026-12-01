import { clipDetector } from './micClip';

function run(levels: Array<[level: number, at: number]>) {
    const events: string[] = [];
    const d = clipDetector({
        start: (at) => events.push(`start@${at}`),
        stop: (at) => events.push(`stop@${at}`),
    });
    for (const [level, at] of levels) d.feed(level, at);
    return events;
}

it('starts on speech and stops after a pause', () => {
    expect(
        run([
            [0.02, 0],
            [0.3, 100],
            [0.25, 400],
            [0.01, 500],
            [0.01, 1300],
            [0.01, 1400],
        ]),
    ).toEqual(['start@100', 'stop@1400']);
});

it('ignores background noise and short gaps between words', () => {
    expect(
        run([
            [0.08, 0],
            [0.3, 100],
            [0.01, 200],
            [0.3, 800],
            [0.01, 900],
            [0.3, 1500],
        ]),
    ).toEqual(['start@100']);
});

it('cuts a clip off at ten seconds of continuous talking', () => {
    const levels: Array<[number, number]> = [];
    for (let at = 0; at <= 10_000; at += 500) levels.push([0.3, at]);
    expect(run(levels)).toEqual(['start@0', 'stop@10000']);
});
