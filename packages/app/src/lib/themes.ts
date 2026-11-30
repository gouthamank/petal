export type Scheme = 'dark' | 'light';

export type ThemeColors = Record<
    | 'bg'
    | 'bg-2'
    | 'bg-3'
    | 'fg'
    | 'dim'
    | 'line'
    | 'select'
    | 'accent'
    | 'accent-ink'
    | 'ok'
    | 'warn'
    | 'err'
    | 'blue'
    | 'cyan'
    | 'magenta',
    string
>;

export interface Theme {
    id: string;
    label: string;
    scheme: Scheme;
    colors: ThemeColors;
    glow?: boolean;
}

const darkStatus = {
    'accent-ink': '#1a0b10',
    ok: '#7bd88f',
    warn: '#e6c07b',
    err: '#f07178',
    blue: '#82aaff',
    cyan: '#89ddff',
    magenta: '#c792ea',
};

const lightStatus = {
    'accent-ink': '#ffffff',
    ok: '#2f8f4a',
    warn: '#a8741a',
    err: '#c6423d',
    blue: '#2f5fbf',
    cyan: '#187f99',
    magenta: '#8a4fbf',
};

export const themes: Theme[] = [
    {
        id: 'ink',
        label: 'ink',
        scheme: 'dark',
        colors: {
            ...darkStatus,
            bg: '#0e0f13',
            'bg-2': '#15161c',
            'bg-3': '#1d1f27',
            fg: '#d9d9df',
            dim: '#737585',
            line: '#2c2e3a',
            select: '#2a2c3a',
            accent: '#f08aa8',
        },
    },
    {
        id: 'dusk',
        label: 'dusk',
        scheme: 'dark',
        colors: {
            ...darkStatus,
            bg: '#151118',
            'bg-2': '#1d1721',
            'bg-3': '#271f2c',
            fg: '#e6dde9',
            dim: '#8b7f94',
            line: '#352b3c',
            select: '#35293c',
            accent: '#ff9fbd',
        },
    },
    {
        id: 'moss',
        label: 'moss',
        scheme: 'dark',
        colors: {
            ...darkStatus,
            bg: '#0e1310',
            'bg-2': '#141b16',
            'bg-3': '#1b241e',
            fg: '#d7e1d9',
            dim: '#73857a',
            line: '#25322a',
            select: '#233329',
            accent: '#f2a3b6',
        },
    },
    {
        id: 'midnight',
        label: 'midnight',
        scheme: 'dark',
        colors: {
            ...darkStatus,
            bg: '#0b0f1c',
            'bg-2': '#111727',
            'bg-3': '#172034',
            fg: '#d6ddf1',
            dim: '#6f7a99',
            line: '#212b44',
            select: '#1e2944',
            accent: '#ff93b4',
        },
    },
    {
        id: 'amber',
        label: 'amber',
        scheme: 'dark',
        glow: true,
        colors: {
            bg: '#140d00',
            'bg-2': '#1b1200',
            'bg-3': '#241800',
            fg: '#ffb000',
            dim: '#8a6200',
            line: '#4a3300',
            select: '#2e2000',
            accent: '#ffd27a',
            'accent-ink': '#140d00',
            ok: '#ffc23d',
            warn: '#ffb000',
            err: '#ff8a3d',
            blue: '#ffcf70',
            cyan: '#ffd98f',
            magenta: '#ffbe55',
        },
    },
    {
        id: 'paper',
        label: 'paper',
        scheme: 'light',
        colors: {
            ...lightStatus,
            bg: '#fbfaf6',
            'bg-2': '#f3f1ea',
            'bg-3': '#e9e6dc',
            fg: '#23222a',
            dim: '#8a877c',
            line: '#d6d2c4',
            select: '#e7e2d4',
            accent: '#c9467a',
        },
    },
    {
        id: 'sakura',
        label: 'sakura',
        scheme: 'light',
        colors: {
            ...lightStatus,
            bg: '#fdf6f7',
            'bg-2': '#f8ecef',
            'bg-3': '#f1dfe4',
            fg: '#2a2226',
            dim: '#8f7d85',
            line: '#e7d1d8',
            select: '#f3dce3',
            accent: '#c33d72',
        },
    },
    {
        id: 'mist',
        label: 'mist',
        scheme: 'light',
        colors: {
            ...lightStatus,
            bg: '#f6f8fa',
            'bg-2': '#eef1f5',
            'bg-3': '#e3e8ee',
            fg: '#1f2430',
            dim: '#757f8e',
            line: '#d3d9e2',
            select: '#e0e6ee',
            accent: '#c4447a',
        },
    },
    {
        id: 'sand',
        label: 'sand',
        scheme: 'light',
        colors: {
            ...lightStatus,
            bg: '#f7f2e8',
            'bg-2': '#efe8da',
            'bg-3': '#e5dcc9',
            fg: '#2b261d',
            dim: '#877e6c',
            line: '#d9ceb7',
            select: '#e7ddc7',
            accent: '#b4456e',
        },
    },
    {
        id: 'matcha',
        label: 'matcha',
        scheme: 'light',
        colors: {
            ...lightStatus,
            bg: '#f5f8f2',
            'bg-2': '#ebf0e6',
            'bg-3': '#dfe7d8',
            fg: '#1f2a21',
            dim: '#73806f',
            line: '#cfdac7',
            select: '#dde7d4',
            accent: '#bf4473',
        },
    },
];

export const defaultTheme: Record<Scheme, string> = { dark: 'ink', light: 'paper' };

export const themeFor = (scheme: Scheme, id: string): Theme =>
    themes.find((t) => t.id === id && t.scheme === scheme) ??
    themes.find((t) => t.id === defaultTheme[scheme])!;

export const skins = ['tui', 'luna', 'modern'] as const;
export type Skin = (typeof skins)[number];

// Non-tui styles bring their own palettes; luna is a light-only look.
export const skinPalettes: Record<Exclude<Skin, 'tui'>, Record<Scheme, ThemeColors>> = {
    modern: {
        dark: {
            bg: '#1a1b20',
            'bg-2': '#16171b',
            'bg-3': '#111216',
            fg: '#e6e7eb',
            dim: '#9497a3',
            line: '#2a2c33',
            select: '#272932',
            accent: '#5865f2',
            'accent-ink': '#ffffff',
            ok: '#23a55a',
            warn: '#f0b232',
            err: '#f23f43',
            blue: '#00a8fc',
            cyan: '#35c2d6',
            magenta: '#eb459e',
        },
        light: {
            bg: '#ffffff',
            'bg-2': '#f2f3f5',
            'bg-3': '#e3e5e8',
            fg: '#313338',
            dim: '#5c5e66',
            line: '#e1e2e4',
            select: '#e0e1e5',
            accent: '#5865f2',
            'accent-ink': '#ffffff',
            ok: '#248046',
            warn: '#b97a09',
            err: '#da373c',
            blue: '#006ce7',
            cyan: '#0f8fa3',
            magenta: '#c53a8a',
        },
    },
    luna: {
        light: {
            bg: '#ece9d8',
            'bg-2': '#f5f4ea',
            'bg-3': '#ffffff',
            fg: '#000000',
            dim: '#5f5d52',
            line: '#aca899',
            select: '#c1d2ee',
            accent: '#0054e3',
            'accent-ink': '#ffffff',
            ok: '#2e8b2e',
            warn: '#b06e00',
            err: '#c0392b',
            blue: '#0046c7',
            cyan: '#007a99',
            magenta: '#8c3ab0',
        },
        dark: {
            bg: '#1e1e1b',
            'bg-2': '#272724',
            'bg-3': '#141412',
            fg: '#ecebe4',
            dim: '#a8a596',
            line: '#4a4842',
            select: '#2b4777',
            accent: '#6ea8ff',
            'accent-ink': '#08142b',
            ok: '#62cf62',
            warn: '#f0b44a',
            err: '#ff6f61',
            blue: '#6ea8ff',
            cyan: '#4fc6d9',
            magenta: '#c88cf0',
        },
    },
};
