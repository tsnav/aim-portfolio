/** Tema do AIM: direção visual C "Fintech Clara" (design/f2/direcao-c-fintech-clara.html). */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', './node_modules/@tremor/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        papel: 'var(--c-papel)',
        superficie: 'var(--c-superficie)',
        'superficie-2': 'var(--c-superficie-2)',
        linha: 'var(--c-linha)',
        'borda-campo': 'var(--c-borda-campo)',
        tinta: 'var(--c-tinta)',
        'tinta-2': 'var(--c-tinta-2)',
        'tinta-3': 'var(--c-tinta-3)',
        acento: 'var(--c-acento)',
        'acento-forte': 'var(--c-acento-forte)',
        'acento-suave': 'var(--c-acento-suave)',
        'acento-medio': 'var(--c-acento-medio)',
        ok: 'var(--c-ok)', 'ok-bg': 'var(--c-ok-bg)',
        atencao: 'var(--c-atencao)', 'atencao-bg': 'var(--c-atencao-bg)',
        critico: 'var(--c-critico)', 'critico-bg': 'var(--c-critico-bg)',
        info: 'var(--c-info)', 'info-bg': 'var(--c-info-bg)',
        // Tremor usa estas chaves; apontam para os mesmos tokens
        tremor: {
          brand: { faint: '#F5E7DF', muted: '#D69A80', subtle: '#D69A80', DEFAULT: '#A94A24', emphasis: '#8A3B1B', inverted: '#FFFFFF' },
          background: { muted: '#F3F0EB', subtle: '#F3F0EB', DEFAULT: '#FFFFFF', emphasis: '#1D1B19' },
          border: { DEFAULT: '#E8E3DC' },
          ring: { DEFAULT: '#E8E3DC' },
          content: { subtle: '#6B655E', DEFAULT: '#57524C', emphasis: '#1D1B19', strong: '#1D1B19', inverted: '#FFFFFF' },
        },
      },
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', '"Segoe UI"', 'sans-serif'] },
      borderRadius: { sm: '6px', md: '10px', lg: '16px', 'tremor-small': '6px', 'tremor-default': '10px', 'tremor-full': '999px' },
      fontSize: {
        'tremor-label': ['0.75rem', { lineHeight: '1rem' }],
        'tremor-default': ['0.875rem', { lineHeight: '1.25rem' }],
        'tremor-title': ['1.125rem', { lineHeight: '1.75rem' }],
        'tremor-metric': ['1.875rem', { lineHeight: '2.25rem' }],
      },
      boxShadow: {
        moldura: '0 1px 2px rgba(29,27,25,.04), 0 24px 60px -20px rgba(29,27,25,.14)',
        hover: '0 1px 2px rgba(29,27,25,.05), 0 10px 24px -12px rgba(29,27,25,.18)',
        cartao: '0 0 0 1px rgba(29,27,25,.05)',
        painel: '-24px 0 60px -20px rgba(29,27,25,.25)',
        'tremor-input': '0 1px 2px 0 rgb(0 0 0 / 0.05)',
        'tremor-card': '0 0 0 1px rgba(29,27,25,.05)',
        'tremor-dropdown': '0 4px 6px -1px rgb(0 0 0 / 0.1)',
      },
    },
  },
  plugins: [],
}
