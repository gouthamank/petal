import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';
import { stringsPlugin } from './eslint-strings.js';

const ignores = { ignores: ['dist/**', 'out/**', 'release/**', 'public/**', 'node_modules/**'] };

export const base = [
    ignores,
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        languageOptions: { globals: { ...globals.node } },
        rules: {
            '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            group: ['../*'],
                            message: 'Use the package alias (#app/, #server/, ...).',
                        },
                    ],
                },
            ],
        },
    },
    eslintConfigPrettier,
];

export const react = [
    ...base,
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: { globals: { ...globals.browser } },
        plugins: { 'react-hooks': reactHooks },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
        },
    },
    {
        files: ['src/**/*.tsx'],
        ignores: ['**/*.test.tsx', 'src/features/debug/**'],
        plugins: { petal: stringsPlugin },
        rules: { 'petal/no-ui-literals': 'error' },
    },
];
