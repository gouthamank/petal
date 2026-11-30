export const callShortcuts = {
    mute: 'm',
    deafen: 'd',
    camera: 'e',
    screen: 's',
    inspect: 'i',
} as const;

export type CallAction = keyof typeof callShortcuts;

export const shortcutLabel = (action: CallAction) =>
    `Ctrl+Shift+${callShortcuts[action].toUpperCase()}`;

export const actionForKey = (key: string): CallAction | undefined =>
    (Object.keys(callShortcuts) as CallAction[]).find((a) => callShortcuts[a] === key);
