import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './estilos/global.css'
import { App } from './App'
import { BASE } from './lib/base'
import { ProvedorSessao } from './lib/sessao'
import { ProvedorAviso } from './shell/aviso'
import { ProvedorDicas } from './componentes/Dica'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
})

const raiz = document.getElementById('raiz')
if (!raiz) throw new Error('Elemento #raiz não encontrado')

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* basename: o site pode ser publicado num subcaminho (npm run build -- --base=/aim/) */}
      <BrowserRouter basename={BASE || '/'}>
        <ProvedorAviso>
          <ProvedorSessao>
            <ProvedorDicas>
              <App />
            </ProvedorDicas>
          </ProvedorSessao>
        </ProvedorAviso>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
