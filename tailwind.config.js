/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: {
          DEFAULT: '#F7F6F2',
          subtle: '#EFECE6',
        },
        navy: {
          DEFAULT: '#0F1E36',
          light: '#1B3154',
          muted: '#3B5175',
          tint: '#EBF0F7',
        },
        teal: {
          DEFAULT: '#0D9488',
          dark: '#0F766E',
          light: '#14B8A6',
          tint: '#E6F7F5',
        },
        amber: {
          DEFAULT: '#D97706',
          dark: '#B45309',
          tint: '#FEF3C7',
        },
        crimson: {
          DEFAULT: '#DC2626',
          tint: '#FEE2E2',
        },
        ink: {
          DEFAULT: '#121926',
          secondary: '#4B5565',
          muted: '#697586',
        },
        border: {
          DEFAULT: '#E5E3DC',
          strong: '#D1CEC4',
        },
      },
      borderRadius: {
        card: '20px',
        sheet: '24px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 30, 54, 0.04), 0 4px 14px rgba(15, 30, 54, 0.03)',
        elevated: '0 10px 30px rgba(15, 30, 54, 0.09)',
      },
    },
  },
  plugins: [],
};
