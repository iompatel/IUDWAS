/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        apple: {
          blue: '#007AFF',
          'blue-dark': '#0062CC',
          purple: '#AF52DE',
          indigo: '#5856D6',
          pink: '#FF2D55',
          green: '#34C759',
          orange: '#FF9500',
          red: '#FF3B30',
          teal: '#30B0C7',
          yellow: '#FFCC00',
          gray: {
            1: '#8E8E93',
            2: '#AEAEB2',
            3: '#C7C7CC',
            4: '#D1D1D6',
            5: '#E5E5EA',
            6: '#F2F2F7',
          },
          bg: {
            light: '#F5F5F7',
            dark: '#000000',
          },
          surface: {
            light: '#FFFFFF',
            dark: '#1C1C1E',
            elevated: '#2C2C2E',
            tertiary: '#3A3A3C',
          },
          border: {
            light: 'rgba(60, 60, 67, 0.10)',
            dark: 'rgba(235, 235, 245, 0.12)',
          },
        },
        canvas: {
          light: '#F5F5F7',
          dark: '#000000',
        },
        panel: {
          light: '#FFFFFF',
          dark: '#1C1C1E',
        },
        raised: {
          light: '#FFFFFF',
          dark: '#2C2C2E',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"SF Pro"',
          'system-ui',
          'sans-serif',
        ],
      },
      fontSize: {
        display: ['clamp(2.25rem, 4.5vw, 3.5rem)', { lineHeight: '1.04', letterSpacing: '-0.035em', fontWeight: '700' }],
        title1: ['2rem', { lineHeight: '1.12', letterSpacing: '-0.03em', fontWeight: '700' }],
        title2: ['1.5rem', { lineHeight: '1.18', letterSpacing: '-0.024em', fontWeight: '700' }],
        title3: ['1.1875rem', { lineHeight: '1.25', letterSpacing: '-0.018em', fontWeight: '600' }],
        headline: ['1.0625rem', { lineHeight: '1.35', letterSpacing: '-0.014em', fontWeight: '600' }],
        body: ['0.9375rem', { lineHeight: '1.55', letterSpacing: '-0.011em' }],
        subhead: ['0.8125rem', { lineHeight: '1.45', letterSpacing: '-0.006em' }],
        caption: ['0.6875rem', { lineHeight: '1.35', letterSpacing: '0.01em' }],
      },
      boxShadow: {
        'apple-sm': '0 1px 2px rgba(0, 0, 0, 0.04)',
        'apple-card': '0 1px 2px rgba(16, 24, 40, 0.03), 0 8px 24px -14px rgba(16, 24, 40, 0.12)',
        'apple-modal': '0 32px 70px -24px rgba(0, 0, 0, 0.35), 0 12px 28px -12px rgba(0, 0, 0, 0.18)',
        'apple-glass': 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.35)',
        'apple-glow-blue': '0 10px 30px -12px rgba(0, 122, 255, 0.55)',
        'apple-glow-purple': '0 10px 30px -12px rgba(175, 82, 222, 0.45)',
        soft: '0 1px 2px rgba(16, 24, 40, 0.03), 0 10px 30px -18px rgba(16, 24, 40, 0.18)',
        float: '0 2px 6px rgba(16, 24, 40, 0.05), 0 24px 60px -28px rgba(16, 24, 40, 0.28)',
      },
      backdropBlur: {
        apple: '28px',
        heavy: '40px',
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
        ios: '1.25rem',
      },
      maxWidth: {
        content: '1320px',
      },
      transitionTimingFunction: {
        apple: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
