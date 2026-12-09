/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"DM Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        'dark-bg': '#000000',
        'dark-elevated': '#121212',
        'dark-card': '#181818',
        'dark-hover': '#242424',
        'dark-border': '#282828',
        cream: '#FFFFFF',
        'stone-muted': '#A7A7A7',
        accent: '#1ED760',
        'accent-hover': '#3BE477',
        'accent-rose': '#E60023',
        'accent-sage': '#1ED760',
        'blue-primary': '#1ED760',
        'blue-secondary': '#1DB954',
        'blue-accent': '#3BE477',
      },
      height: {
        screen: '100vh',
      },
      boxShadow: {
        'card-lift': '0 12px 32px rgba(0, 0, 0, 0.55)',
        'play-btn': '0 8px 20px rgba(0, 0, 0, 0.45)',
      },
    },
  },
  plugins: [],
};
