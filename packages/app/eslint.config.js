import { react } from '@petal/config/eslint';

export default [
    {
        ignores: [
            'src/audio/denoise-worklet.js',
            'src/audio/screen-audio-worklet.js',
            'scripts/**',
        ],
    },
    ...react,
];
