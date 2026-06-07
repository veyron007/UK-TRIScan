/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Government brand palette
        govdeep: '#0b3b6f',
        govblue: '#0e4d92',
        teal: {
          DEFAULT: '#0e9488',
          soft: '#14b8a6',
        },
        // Risk semantics
        risk: {
          high: '#dc2626', // red-600
          medium: '#f59e0b', // amber-500
          low: '#10b981', // emerald-500
        },
        // Neutral surfaces
        surface: {
          DEFAULT: '#ffffff',
          muted: '#f8fafc', // slate-50
          sunken: '#f1f5f9', // slate-100
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 1px 2px 0 rgba(15, 23, 42, 0.04), 0 1px 3px 0 rgba(15, 23, 42, 0.06)',
        card: '0 1px 3px rgba(15, 23, 42, 0.06), 0 8px 24px -12px rgba(11, 59, 111, 0.18)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
      },
    },
  },
  plugins: [],
};
