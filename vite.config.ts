import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// Portal AIM, versão de portfólio: porta fixa 5180, separada do Supabase local (5542x).
export default defineConfig(({ mode }) => {
  // VITE_MODO_DADOS: ao_vivo (padrão) e gravar usam o Supabase local; estatico usa public/dados (site publicado)
  const modo = loadEnv(mode, process.cwd(), '').VITE_MODO_DADOS ?? 'ao_vivo'
  const cliente = modo === 'estatico' ? './src/lib/cliente.estatico.ts' : './src/lib/cliente.real.ts'
  return {
  plugins: [react()],
  resolve: { alias: {
    '@cliente-dados': fileURLToPath(new URL(cliente, import.meta.url)),
    '@': fileURLToPath(new URL('./src', import.meta.url)),
  } },
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ['echarts'],
          graficos: ['recharts'],
          tremor: ['@tremor/react'],
        },
      },
    },
  },
}
})
