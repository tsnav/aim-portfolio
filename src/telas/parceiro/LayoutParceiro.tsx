/** Shell do Portal do Parceiro (externo): linguagem de parceiro, celular primeiro, só os dados do próprio cliente. */
import { NavLink, Navigate, Outlet } from 'react-router-dom'
import { Gift, Home, Target } from 'lucide-react'
import { cx } from '@/componentes/base'
import { PERSONA_PADRAO, personaPorChave } from '@/lib/perfis'
import { useSessao } from '@/lib/sessao'
import { CHAVE_ANTERIOR, useTrocarPerfil } from '@/shell/SeletorPerfil'
import { useAnuncioDeRota } from '@/lib/useAnuncioDeRota'
import { Termo } from '@/componentes/Dica'
import { BotaoTour } from '@/tour/Tour'
import { SeletorIdioma } from '@/shell/SeletorIdioma'
import { useViewport } from '@/lib/useViewport'
import { tr } from '@/lib/idioma'
import { explicar } from '@/lib/glossario'

// versão de portfólio: só as três telas do tour (Início, Metas e Benefícios)
const ITENS = [
  { para: '/parceiro', rotulo: tr('Início', 'Home'), curto: tr('Início', 'Home'), icone: Home, fim: true },
  { para: '/parceiro/metas', rotulo: tr('Minhas metas', 'My goals'), curto: tr('Metas', 'Goals'), icone: Target },
  { para: '/parceiro/beneficios', rotulo: tr('Meus benefícios', 'My benefits'), curto: tr('Benefícios', 'Benefits'), icone: Gift },
]

function anterior() {
  try { return personaPorChave(window.sessionStorage.getItem(CHAVE_ANTERIOR)) ?? PERSONA_PADRAO } catch { return PERSONA_PADRAO }
}

// barra de baixo do celular: 3 itens com texto de 11 px
const ITEM_CELULAR = 'flex min-w-0 flex-col items-center justify-start gap-0.5 px-0.5 py-2 text-center text-[11px] font-medium leading-tight'

export function LayoutParceiro() {
  const { perfil, trocando } = useSessao()
  const trocar = useTrocarPerfil()
  // título da aba = h1 da tela e foco no h1 a cada troca de rota (WCAG 2.4.2)
  useAnuncioDeRota()
  useViewport('aparelho')
  if (!perfil) return null
  if (perfil.papel !== 'cliente') return <Navigate to="/inicio" replace />
  const volta = anterior()
  return (
    // celular: espaço inferior para a barra de baixo (80 px)
    <div className="min-h-screen bg-papel pb-20 lg:pb-0">
      <a href="#conteudo" className="sr-only-foco fixed left-2 top-2 z-[70] rounded-sm bg-tinta px-3 py-2 text-papel">{tr('Pular para o conteúdo', 'Skip to content')}</a>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-tinta px-4 py-2 text-center text-[13px] text-papel">
        {/* selo visível em qualquer largura: o portal é demonstração com dados fictícios */}
        <Termo contexto="parceiro" dica={explicar('Dados fictícios', 'parceiro')} className="whitespace-nowrap rounded-full bg-acento-suave px-2.5 py-0.5 text-[12px] font-semibold text-acento-forte">{tr('Dados fictícios', 'Fictional data')}</Termo>
        <span>{tr('Demonstração: você está no portal como', 'Demo: you are viewing the portal as')} <b>{perfil.clienteNome}</b> ({perfil.nome}).</span>
        <button type="button" disabled={trocando} onClick={() => void trocar(volta)} className="min-h-6 font-semibold text-acento-medio underline underline-offset-2">
          {tr(`Voltar ao AIM como ${volta.nome}`, `Back to AIM as ${volta.nome}`)}
        </button>
        <BotaoTour claro />
        <SeletorIdioma claro />
      </div>
      <header className="sticky top-0 z-30 border-b border-linha bg-papel/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 md:px-8">
          <span className="whitespace-nowrap text-[22px] font-bold tracking-[-0.05em]">AIM<span className="text-acento">.</span> <span className="text-[15px] font-semibold tracking-[-0.02em] text-tinta-2">{tr('Parceiro', 'Partner')}</span></span>
          <nav aria-label={tr('Portal do parceiro', 'Partner Portal')} className="ml-auto hidden items-center gap-0.5 lg:flex">
            {ITENS.map((i) => (
              <NavLink key={i.para} to={i.para} end={i.fim}
                className={({ isActive }) => cx('whitespace-nowrap rounded-sm px-2 py-2 text-[13px] font-medium', isActive ? 'bg-superficie text-tinta shadow-[0_0_0_1px_var(--c-linha)]' : 'text-tinta-2 hover:bg-superficie-2')}>
                {i.rotulo}
              </NavLink>
            ))}
          </nav>
          <span className="ml-auto text-right text-[13px] font-semibold leading-tight lg:ml-3">{perfil.clienteNome}<small className="block font-normal text-tinta-3">{perfil.nome}</small></span>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="outline-none mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 md:px-8 md:py-8 [&_.link-acento]:min-h-6"><Outlet /></main>
      <nav aria-label={tr('Portal do parceiro, celular', 'Partner Portal, mobile')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-linha bg-superficie lg:hidden">
        {ITENS.map((i) => (
          <NavLink key={i.para} to={i.para} end={i.fim}
            className={({ isActive }) => cx(ITEM_CELULAR, isActive ? 'text-acento' : 'text-tinta-2')}>
            <i.icone aria-hidden className="h-5 w-5 flex-none" /><span className="max-w-full break-words">{i.curto}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
