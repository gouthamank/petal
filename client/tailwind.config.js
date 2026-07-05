/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Jost', 'sans-serif'],
      },
      colors: {
        sol: {
          base3:  '#fdf6e3',
          base2:  '#eee8d5',
          base1:  '#93a1a1',
          base00: '#657b83',
          base01: '#586e75',
          base02: '#073642',
          yellow:  '#b58900',
          orange:  '#cb4b16',
          red:     '#dc322f',
          magenta: '#d33682',
          violet:  '#6c71c4',
          blue:    '#268bd2',
          cyan:    '#2aa198',
          green:   '#859900',
        },
      },
      keyframes: {
        'tile-enter': {
          from: { opacity: '0', transform: 'scale(0.93)' },
          to:   { opacity: '1', transform: 'scale(1)' },
        },
        'tile-exit': {
          from: { opacity: '1', transform: 'scale(1)' },
          to:   { opacity: '0', transform: 'scale(0.93)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'sheet-up': {
          from: { transform: 'translateY(100%)' },
          to:   { transform: 'translateY(0)' },
        },
        'modal-in': {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to:   { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'tile-enter': 'tile-enter 0.25s ease-out forwards',
        'tile-exit':  'tile-exit 0.25s ease-in forwards',
        'fade-in':    'fade-in 0.15s ease-out',
        'sheet-up':   'sheet-up 0.25s ease-out',
        'modal-in':   'modal-in 0.18s ease-out',
      },
    },
  },
  plugins: [],
};
