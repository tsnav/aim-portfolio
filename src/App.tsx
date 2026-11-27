/** Rotas da versão de portfólio. Telas carregadas sob demanda. */
import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useSessao } from './lib/sessao'
import { EN, tr } from './lib/idioma'
import { Carregando, Erro } from './componentes/base'
import { Layout } from './shell/Layout'
import { LimiteDeErro } from './componentes/LimiteDeErro'
import { LayoutParceiro } from './telas/parceiro/LayoutParceiro'
import { ROTAS_GTN } from './telas/gtn/rotas'
import { ROTAS_EVIDENCIAS } from './telas/evidencias/rotas'
import { ROTAS_SIMULADOR } from './telas/simulador/rotas'
import { ROTAS_AUDITORIA } from './telas/auditoria/rotas'
import { ProvedorTour } from './tour/Tour'

// versão de portfólio: só as telas do tour; link antigo cai no Início
const ROTAS_O2 = [...ROTAS_GTN, ...ROTAS_EVIDENCIAS, ...ROTAS_SIMULADOR, ...ROTAS_AUDITORIA]

const Inicio = lazy(() => import('./telas/inicio/Inicio'))
const Pendencias = lazy(() => import('./telas/Pendencias'))
const ClientesLista = lazy(() => import('./telas/clientes/ClientesLista'))
const ClienteFicha = lazy(() => import('./telas/clientes/ClienteFicha'))
const Carteira = lazy(() => import('./telas/verbas/Carteira'))
const Campanhas = lazy(() => import('./telas/verbas/Campanhas'))
const CampanhaDetalhe = lazy(() => import('./telas/verbas/CampanhaDetalhe'))
const Acoes = lazy(() => import('./telas/verbas/Acoes'))
const AcaoDetalhe = lazy(() => import('./telas/verbas/AcaoDetalhe'))
const RoiHistorico = lazy(() => import('./telas/verbas/RoiHistorico'))
const Vendedores = lazy(() => import('./telas/verbas/Vendedores'))
const Prebates = lazy(() => import('./telas/verbas/Prebates'))
const ParceiroInicio = lazy(() => import('./telas/parceiro/ParceiroInicio'))
const ParceiroMetas = lazy(() => import('./telas/parceiro/ParceiroMetas'))
const ParceiroBeneficios = lazy(() => import('./telas/parceiro/ParceiroBeneficios'))

export function App() {
  const { perfil, carregando, erro } = useSessao()
  if (carregando) return <div className="px-10"><Carregando texto={tr('Entrando na demo', 'Signing in to the demo')} /></div>
  if (erro || !perfil) {
    return (
      <main className="mx-auto max-w-2xl p-10">
        <h1 className="sr-only">{tr('AIM: não foi possível entrar na demo', 'AIM: could not sign in to the demo')}</h1>
        <Erro mensagem={erro ?? tr('Sem sessão.', 'No session.')} aoTentarDeNovo={() => window.location.reload()} />
        {/* só o time vê esta tela: os comandos ficam num bloco à parte, abaixo do texto amigável */}
        <section aria-labelledby="para-quem-apresenta" className="mt-6 rounded-md bg-superficie-2 p-4 text-[13px] text-tinta-2">
          <h2 id="para-quem-apresenta" className="text-[13px] font-semibold text-tinta">{tr('Para quem apresenta a demo', 'For the demo presenter')}</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {EN ? (
              <>
                <li>Check that local Supabase is running: <code className="font-mono text-tinta">npx supabase start</code></li>
                <li>Check that the seed was loaded: <code className="font-mono text-tinta">python -I dados/carregar_seed.py</code></li>
                <li>Check that <code className="font-mono text-tinta">VITE_SENHA_DEMO</code> is in <code className="font-mono text-tinta">.env.local</code>.</li>
              </>
            ) : (
              <>
                <li>Confira se o Supabase local está no ar: <code className="font-mono text-tinta">npx supabase start</code></li>
                <li>Confira se o seed foi carregado: <code className="font-mono text-tinta">python -I dados/carregar_seed.py</code></li>
                <li>Confira se <code className="font-mono text-tinta">VITE_SENHA_DEMO</code> está em <code className="font-mono text-tinta">.env.local</code>.</li>
              </>
            )}
          </ol>
        </section>
      </main>
    )
  }
  return (
    <LimiteDeErro>
    <ProvedorTour>
    <Suspense fallback={<div className="px-10"><Carregando texto={tr('Abrindo a tela', 'Opening the screen')} /></div>}>
      <Routes>
        <Route path="/parceiro" element={<LayoutParceiro />}>
          <Route index element={<ParceiroInicio />} />
          <Route path="metas" element={<ParceiroMetas />} />
          <Route path="beneficios" element={<ParceiroBeneficios />} />
        </Route>
        <Route element={<Layout />}>
          <Route path="/inicio" element={<Inicio />} />
          <Route path="/pendencias" element={<Pendencias />} />
          <Route path="/clientes" element={<ClientesLista />} />
          <Route path="/clientes/:codigo" element={<ClienteFicha />} />
          <Route path="/gtn" element={<Navigate to="/gtn/cascata" replace />} />
          <Route path="/auditoria" element={<Navigate to="/auditoria/riscos" replace />} />
          {/* o Simulador mostra só o cenário da aprovação do Co-Op */}
          <Route path="/simulador" element={<Navigate to="/simulador/CN-0003" replace />} />
          <Route path="/verbas" element={<Navigate to="/inicio" replace />} />
          <Route path="/verbas/carteira" element={<Carteira />} />
          <Route path="/verbas/campanhas" element={<Campanhas />} />
          <Route path="/verbas/campanhas/:codigo" element={<CampanhaDetalhe />} />
          <Route path="/verbas/acoes" element={<Acoes />} />
          <Route path="/verbas/acoes/:codigo" element={<AcaoDetalhe />} />
          <Route path="/verbas/roi" element={<RoiHistorico />} />
          <Route path="/verbas/vendedores" element={<Vendedores />} />
          <Route path="/verbas/prebates" element={<Prebates />} />
          {ROTAS_O2.map(({ caminho, Tela }) => <Route key={caminho} path={caminho} element={<Tela />} />)}
        </Route>
        <Route path="*" element={<Navigate to={perfil.papel === 'cliente' ? '/parceiro' : '/inicio'} replace />} />
      </Routes>
    </Suspense>
    </ProvedorTour>
    </LimiteDeErro>
  )
}
