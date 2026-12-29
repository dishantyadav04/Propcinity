import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class'],
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './hooks/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      container: {
        center: true,
        padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
        screens: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1400px' },
      },
      colors: {
        background: 'var(--background)',
        surface: 'var(--surface)',
        'surface-raised': 'var(--surface-raised)',
        'surface-dark': 'var(--surface-dark)',
        border: 'var(--border)',
        'border-strong': 'var(--border-strong)',
        primary: 'var(--primary)',
        'primary-strong': 'var(--primary-strong)',
        'primary-light': 'var(--primary-light)',
        'primary-glow': 'var(--primary-glow)',
        success: 'var(--success)',
        'success-light': 'var(--success-light)',
        warning: 'var(--warning)',
        'warning-light': 'var(--warning-light)',
        danger: 'var(--danger)',
        'danger-light': 'var(--danger-light)',
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        'text-muted': 'var(--text-muted)',
        'text-inverse': 'var(--text-inverse)',
        // RERA dossier semantic aliases (ported from PropLedger) mapped onto
        // Propcinity's CSS variables so light/dark themes stay in sync.
        paper: 'var(--background)',
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          inverse: 'var(--text-inverse)',
        },
        line: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
        brand: {
          DEFAULT: 'var(--primary)',
          strong: 'var(--primary-strong)',
          hover: 'var(--primary-hover)',
          pressed: 'var(--primary-pressed)',
          light: 'var(--primary-light)',
        },
        status: {
          success: 'var(--success)',
          'success-light': 'var(--success-light)',
          warning: 'var(--warning)',
          'warning-light': 'var(--warning-light)',
          danger: 'var(--danger)',
          'danger-light': 'var(--danger-light)',
        },
      },
      fontFamily: {
        // The full self-hosted stack (latin, latin-ext, system fallbacks) lives
        // in the CSS variable itself — see app/globals.css.
        display: ['var(--font-display)'],
        sans: ['var(--font-body)'],
        mono: ['var(--font-mono)'],
      },
      fontWeight: {
        // Bricolage Grotesque caps cleanly at 800; avoid browser-synthesised 900.
        black: '800',
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
        xs: 'var(--radius-xs)',
        card: 'var(--radius)',
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        'pc-sm': 'var(--shadow-sm)',
        pc: 'var(--shadow)',
        'pc-md': 'var(--shadow-md)',
      },
      keyframes: {
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
    },
  },
  plugins: [],
}

export default config
