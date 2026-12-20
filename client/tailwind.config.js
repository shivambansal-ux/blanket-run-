/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      colors: {
        navy: {
          950: '#060B16',
          900: '#0B1222',
          850: '#0E172B',
          800: '#121D36',
          700: '#1A2847'
        },
        brand: {
          blue: '#3B82F6',
          electric: '#38BDF8',
          teal: '#14B8A6',
          orange: '#F97316'
        }
      },
      boxShadow: {
        glow: '0 0 40px -10px rgba(59, 130, 246, 0.35)',
        'glow-teal': '0 0 40px -10px rgba(20, 184, 166, 0.35)',
        'glow-orange': '0 0 40px -10px rgba(249, 115, 22, 0.35)'
      }
    }
  },
  plugins: []
};
