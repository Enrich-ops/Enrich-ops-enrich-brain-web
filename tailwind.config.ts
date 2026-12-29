import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Enrich brand palette (from brand guide)
        strategy: '#002b49',   // primary navy
        momentum: '#00b5e2',   // light blue accent
        framework: '#383838',  // near-black
        clarity: '#ffffff',
        foundation: '#f4f2f1', // off-white
        atmosphere: '#e9f7fe', // pale blue
        canvas: '#d7d3cc',     // warm gray
        results: '#3f80a4',    // mid blue
      },
      fontFamily: {
        sans: ['var(--font-hanken)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
