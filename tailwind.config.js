/**
 * tailwind.config.js
 * Configures dark mode via `[data-theme="dark"]` attribute and scans app,
 * components, and lib folders for utility classes.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './app/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
    './lib/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
        devanagari: ['"Noto Sans Devanagari"', '"Inter Variable"', 'sans-serif'],
      },
      colors: {
        civic: {
          emerald: '#0F6B4E',
          forest: '#103E3B',
          crimson: '#C81E37',
          sage: '#CFE0BF',
        },
      },
    },
  },
  plugins: [],
};
