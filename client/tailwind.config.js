/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        table: {
          950: '#120f16',
          900: '#18141c',
          800: '#211c27',
          700: '#2d2636',
          600: '#3d3449',
        },
        board: {
          light: '#ead9b5',
          lightShade: '#dcc69c',
          dark: '#6c8b65',
          darkShade: '#5b7855',
          frameTop: '#6b4730',
          frameMid: '#523421',
          frameLip: '#362013',
          gold: '#e6b450',
        },
      },
      fontFamily: {
        pixel: ['"Silkscreen"', '"Press Start 2P"', '"VT323"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'pixel-sm': '0 3px 0 0 rgba(0, 0, 0, 0.45)',
        'pixel-md': '0 5px 0 0 rgba(0, 0, 0, 0.5)',
        'pixel-lg': '0 10px 0 0 #26160d, 0 22px 44px rgba(0, 0, 0, 0.72)',
      },
    },
  },
  plugins: [],
};
