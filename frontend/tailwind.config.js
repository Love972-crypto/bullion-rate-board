/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bullion: {
          ink: '#101418',
          panel: '#171d22',
          gold: '#d6a641',
          pale: '#fff7df',
          line: '#2b333b',
        },
      },
      boxShadow: {
        soft: '0 12px 36px rgba(8, 12, 16, 0.16)',
      },
    },
  },
  plugins: [],
};
