/** Shell interno (6.1): menu lateral, barra superior, área de conteúdo e guarda de rota por perfil. */
import { usePodeAbrir } from '@/lib/acesso'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import * as Popover from '@radix-ui/react-popover'
import {
  Bell, CalendarDays, ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, FlaskConical, RotateCcw, Search,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { usePerfil } from '@/lib/sessao'
import { useAnuncioDeRota } from '@/lib/useAnuncioDeRota'
import { podeAcessar } from '@/lib/perfis'
import { supabase, mensagemDeErro } from '@/lib/supabase'
import { PERIODO_ROTULO } from '@/lib/datas'
import { cx } from '@/componentes/base'
import { usePendenciasPerfil } from '@/dados/pendencias'
import { MENU, type ItemMenu } from './navegacao'
import { SeletorPerfil } from './SeletorPerfil'
import { PaletaComandos } from './PaletaComandos'
import { useAviso } from './aviso'
import { BotaoTour } from '@/tour/Tour'
import { SeletorIdioma } from './SeletorIdioma'
import { useViewport } from '@/lib/useViewport'
import { EN, tr } from '@/lib/idioma'

const CHAVE_MENU = 'aim-menu-recolhido'

function lerRecolhido(): boolean {
  try { return window.localStorage.getItem(CHAVE_MENU) === '1' } catch { return false }
}

function ItemDoMenu({ item, recolhido, contador }: { item: ItemMenu; recolhido: boolean; contador?: number }) {
  const local = useLocation()
  const perfil = usePerfil()
  const Icone = item.icone
  const base = 'flex items-center gap-3 rounded-sm px-3 py-[9px] font-medium transition-colors'
  // item sem submenu que o perfil não abre some do menu (ex.: Simulador para Vendedor e Supply)
  if (!item.sub && !podeAcessar(perfil.papel, item.para)) return null
  const subs = (item.sub ?? []).filter((s) => podeAcessar(perfil.papel, s.para))
  // a sessão é o primeiro segmento do caminho: Auditoria aponta para /auditoria/riscos e fica ativa também em /auditoria/trilha
  const sessao = `/${item.para.split('/')[1]}`
  const ativoSessao = local.pathname === sessao || local.pathname.startsWith(`${sessao}/`)
  const destino = subs[0]?.para ?? item.para
  if (item.sub && subs.length === 0) return null
  return (
    <div>
      <NavLink to={destino} aria-current={ativoSessao ? 'page' : undefined} aria-label={recolhido ? item.rotulo : undefined} title={recolhido ? item.rotulo : undefined}
        className={cx(base, ativoSessao ? 'bg-superficie text-tinta shadow-[0_0_0_1px_var(--c-linha)]' : 'text-tinta-2 hover:bg-superficie-2 hover:text-tinta')}>
        <Icone aria-hidden className={cx('h-[18px] w-[18px] flex-none', ativoSessao && 'text-acento')} strokeWidth={1.75} />
        {!recolhido && <span className="truncate">{item.rotulo}</span>}
        {!recolhido && contador !== undefined && contador > 0 && (
          <span className="num ml-auto rounded-full bg-acento px-1.5 text-[12px] font-semibold text-white"><span aria-hidden>{contador}</span><span className="sr-only">{tr(`${contador} pendências`, `${contador} pending ${contador === 1 ? 'item' : 'items'}`)}</span></span>
        )}
        {!recolhido && item.sub && <span className="ml-auto text-tinta-3">{ativoSessao ? <ChevronDown aria-hidden className="h-4 w-4" /> : <ChevronRight aria-hidden className="h-4 w-4" />}</span>}
      </NavLink>
      {!recolhido && ativoSessao && subs.length > 0 && (
        <ul className="mb-1 ml-[21px] mt-0.5 border-l border-linha pl-3">
          {subs.map((s) => {
            const ativo = local.pathname === s.para || local.pathname.startsWith(`${s.para}/`)
            return (
              <li key={s.para}>
                <NavLink to={s.para} aria-current={ativo ? 'page' : undefined}
                  className={cx('block rounded-sm px-2 py-1.5 text-[13px]', ativo ? 'font-semibold text-acento-forte' : 'text-tinta-2 hover:text-tinta')}>
                  {s.rotulo}
                </NavLink>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const BOTAO_DEMO = 'inline-flex h-[34px] items-center gap-1.5 rounded-sm px-4 text-[13px] font-semibold disabled:opacity-60'

/** Menu da demo: "Resetar demo" pede confirmação antes de apagar o que foi feito na apresentação. */
function MenuDemo() {
  const avisar = useAviso()
  const qc = useQueryClient()
  const navegar = useNavigate()
  const [aberto, setAberto] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  function mudarAberto(v: boolean) {
    setAberto(v)
    if (!v) setConfirmando(false)
  }

  async function resetar() {
    setOcupado(true)
    try {
      const { data, error } = await supabase.rpc('fn_f4_resetar_demo')
      if (error) throw new Error(error.message)
      await qc.invalidateQueries()
      mudarAberto(false)
      navegar('/inicio')
      avisar(data
        ? tr(`Demo resetada: ${data} alterações desfeitas.`, `Demo reset: ${data} ${Number(data) === 1 ? 'change' : 'changes'} undone.`)
        : tr('A demo já estava no estado inicial.', 'The demo was already in its initial state.'))
    } catch (e) {
      avisar(mensagemDeErro(e), { tom: 'erro' })
    } finally {
      setOcupado(false)
    }
  }
  return (
    <Popover.Root open={aberto} onOpenChange={mudarAberto}>
      <Popover.Trigger className="flex h-[38px] items-center gap-1 rounded-md px-2.5 text-[13px] font-semibold text-tinta-2 hover:bg-superficie-2">
        Demo<ChevronDown aria-hidden className="h-4 w-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 w-[300px] rounded-md bg-superficie p-4 shadow-hover ring-1 ring-linha">
          <p className="text-[13px] font-semibold">{tr('Menu da demo', 'Demo menu')}</p>
          {confirmando ? (
            <>
              <p id="demo-confirmacao" className="mt-1 text-[13px] text-tinta-2">{tr('Voltar a demo ao estado inicial? Aprovações, ações criadas, evidências e decisões feitas na apresentação serão apagadas. A trilha de auditoria continua.', 'Reset the demo to its initial state? Approvals, created actions, evidence, and decisions made during the presentation will be deleted. The audit trail is kept.')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void resetar()} disabled={ocupado} aria-describedby="demo-confirmacao" aria-busy={ocupado || undefined}
                  className={cx(BOTAO_DEMO, 'bg-superficie text-critico shadow-[inset_0_0_0_1px_#EBC3CA] hover:bg-critico-bg')}>
                  <RotateCcw aria-hidden className="h-4 w-4" />{ocupado ? tr('Resetando', 'Resetting') : tr('Resetar demo', 'Reset demo')}
                </button>
                {/* foco inicial na opção segura: quem confirmou sem querer não apaga nada com Enter */}
                <button type="button" autoFocus onClick={() => setConfirmando(false)} disabled={ocupado}
                  className={cx(BOTAO_DEMO, 'bg-superficie shadow-[inset_0_0_0_1px_var(--c-borda-campo)] hover:bg-superficie-2')}>
                  {tr('Manter como está', 'Keep as is')}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] text-tinta-2">{tr('Desfaz aprovações, ações criadas e evidências enviadas durante a apresentação.', 'Undoes approvals, created actions, and evidence submitted during the presentation.')}</p>
              <button type="button" onClick={() => setConfirmando(true)}
                className={cx(BOTAO_DEMO, 'mt-3 bg-superficie shadow-[inset_0_0_0_1px_var(--c-borda-campo)] hover:bg-superficie-2')}>
                <RotateCcw aria-hidden className="h-4 w-4" />{tr('Resetar demo', 'Reset demo')}
              </button>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function Notificacoes({ total, alertas }: { total: number; alertas: { chave: string; texto: string; para?: string }[] }) {
  return (
    <Popover.Root>
      <Popover.Trigger aria-label={tr(`Notificações, ${total} pendentes`, `Notifications, ${total} pending`)} className="relative grid h-[38px] w-[38px] place-items-center rounded-md text-tinta-2 hover:bg-superficie-2">
        <Bell aria-hidden className="h-[18px] w-[18px]" />
        {total > 0 && <b className="num absolute right-[3px] top-1 h-[18px] min-w-[18px] rounded-full bg-acento px-[5px] text-[11px] font-semibold leading-[18px] text-white">{total}</b>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-50 w-[360px] rounded-md bg-superficie p-2 shadow-hover ring-1 ring-linha">
          <p className="px-2 pb-1 pt-1 text-[13px] font-semibold">{tr('Notificações', 'Notifications')}</p>
          <ul>
            {alertas.map((a) => (
              <li key={a.chave}>
                <Popover.Close asChild>
                  <Link to={a.para ?? '/pendencias?tipo=alerta'} className="block rounded-sm px-2 py-2 text-[13px] text-tinta-2 hover:bg-superficie-2 hover:text-tinta">{a.texto}</Link>
                </Popover.Close>
              </li>
            ))}
          </ul>
          <Popover.Close asChild>
            <Link to="/pendencias" className="mt-1 block rounded-sm px-2 py-2 text-[13px] font-semibold text-acento hover:bg-superficie-2">{tr(`Ver todas as pendências (${total})`, `View the full inbox (${total})`)}</Link>
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function Layout() {
  const perfil = usePerfil()
  const local = useLocation()
  const [recolhido, setRecolhido] = useState(lerRecolhido)
  const [paleta, setPaleta] = useState(false)
  const pend = usePendenciasPerfil()
  useAnuncioDeRota()
  useViewport('interno')

  useEffect(() => {
    try { window.localStorage.setItem(CHAVE_MENU, recolhido ? '1' : '0') } catch { /* armazenamento indisponível */ }
  }, [recolhido])

  if (perfil.papel === 'cliente') return <Navigate to="/parceiro" replace />
  if (!podeAcessar(perfil.papel, local.pathname)) return <Navigate to="/inicio" replace />

  return (
    <div className="grid min-h-screen" style={{ gridTemplateColumns: `${recolhido ? '76px' : 'var(--w-menu)'} minmax(0,1fr)` }}>
      <a href="#conteudo" className="sr-only-foco fixed left-2 top-2 z-[70] rounded-sm bg-tinta px-3 py-2 text-papel">{tr('Pular para o conteúdo', 'Skip to content')}</a>
      <aside aria-label={tr('Menu principal', 'Main menu')} className="sticky top-0 flex h-screen flex-col gap-6 border-r border-linha px-4 py-6">
        <Link to="/inicio" className="flex items-baseline gap-2 px-3" aria-label={tr('AIM, ir para o Início', 'AIM, go to Home')}>
          <span className="text-[26px] font-bold leading-none tracking-[-0.05em]">AIM<span className="text-acento">.</span></span>
          {!recolhido && <span className="text-[12px] text-tinta-3">by Veltra</span>}
        </Link>
        {/* Só o menu rola; o rodapé (aviso e Recolher menu) fica sempre visível, mesmo com submenu aberto em 900 px */}
        <nav aria-label={tr('Seções do AIM', 'AIM sections')} className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
          {MENU.map((grupo, i) => (
            <div key={i} className="flex flex-col gap-0.5">
              {i > 0 && <div role="separator" className="mx-3 my-2 h-px bg-linha" />}
              {grupo.map((item) => (
                <ItemDoMenu key={item.rotulo} item={item} recolhido={recolhido} contador={item.contador ? pend.total : undefined} />
              ))}
            </div>
          ))}
        </nav>
        <div className="flex flex-none flex-col gap-2">
          <div className="flex items-center gap-2 rounded-md bg-acento-suave p-3 text-[13px] font-semibold text-acento-forte">
            <FlaskConical aria-hidden className="h-[18px] w-[18px] flex-none" />
            {!recolhido && <span>{tr('Dados fictícios', 'Fictional data')}<small className="block text-[12px] font-normal text-tinta-2">{tr('Mockup demonstrativo', 'Demo mockup')}</small></span>}
          </div>
          <button type="button" onClick={() => setRecolhido((v) => !v)} className="flex items-center gap-2 rounded-sm px-3 py-2 text-[12px] text-tinta-3 hover:text-tinta">
            {recolhido ? <ChevronsRight aria-hidden className="h-4 w-4" /> : <ChevronsLeft aria-hidden className="h-4 w-4" />}
            {recolhido ? <span className="sr-only">{tr('Expandir menu', 'Expand menu')}</span> : tr('Recolher menu', 'Collapse menu')}
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-[68px] items-center gap-4 border-b border-linha bg-papel/95 px-10 backdrop-blur">
          <button type="button" onClick={() => setPaleta(true)} aria-label={tr('Busca global, atalho Ctrl+K', 'Global search, shortcut Ctrl+K')}
            className="flex h-[38px] w-[360px] min-w-[180px] shrink items-center gap-2 rounded-md bg-superficie px-3 text-tinta-3 shadow-[inset_0_0_0_1px_var(--c-borda-campo)] hover:shadow-[inset_0_0_0_1px_var(--c-acento)]">
            <Search aria-hidden className="h-[18px] w-[18px]" /><span className="truncate">{tr('Buscar cliente ou ação', 'Search a customer or action')}</span>
            <kbd className="ml-auto whitespace-nowrap rounded px-1.5 py-px font-sans text-[12px] text-tinta-2 bg-superficie-2">Ctrl K</kbd>
          </button>
          <Popover.Root>
            <Popover.Trigger className="flex h-[38px] items-center gap-2 whitespace-nowrap rounded-md px-3 hover:bg-superficie-2">
              <CalendarDays aria-hidden className="h-[18px] w-[18px]" /><span>{PERIODO_ROTULO}</span>
              <small className="hidden text-[12px] text-tinta-3 xl:inline">{tr('4º tri em andamento', 'Q4 in progress')}</small><ChevronDown aria-hidden className="h-4 w-4 text-tinta-3" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content sideOffset={8} className="z-50 w-[280px] rounded-md bg-superficie p-4 text-[13px] text-tinta-2 shadow-hover ring-1 ring-linha">
                {EN
                  ? <><b className="text-tinta">Demo period: Jan to Oct 2026 (year to date).</b> Today is Nov 8, 2026; Q4 is in progress.</>
                  : <><b className="text-tinta">Período da demo: jan a out 2026 (acumulado do ano).</b> Hoje é 08/11/2026; o 4º trimestre está em andamento.</>}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden whitespace-nowrap rounded-full bg-acento-suave px-2.5 py-1 text-[12px] font-semibold text-acento-forte lg:inline">{tr('Dados fictícios', 'Fictional data')}</span>
            <SeletorIdioma />
            <BotaoTour />
            <Notificacoes total={pend.total} alertas={pend.alertas.data ?? []} />
            <MenuDemo />
            <SeletorPerfil />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="mx-auto outline-none flex max-w-[1500px] flex-col gap-8 px-10 pb-16 pt-8">
          <Outlet />
        </main>
      </div>
      <PaletaComandos aberta={paleta} aoMudar={setPaleta} />
    </div>
  )
}

/** Breadcrumb (4.5): Sessão / Subpágina / Entidade. */
export function Migalhas({ itens }: { itens: { rotulo: string; para?: string }[] }): ReactNode {
  const podeAbrir = usePodeAbrir()
  return (
    <nav aria-label={tr('Caminho', 'Breadcrumb')} className="-mb-4 flex flex-wrap items-center gap-2 text-[13px] text-tinta-3">
      {itens.map((it, i) => (
        <span key={`${it.rotulo}-${i}`} className="flex items-center gap-2">
          {i > 0 && <ChevronRight aria-hidden className="h-[14px] w-[14px]" />}
          {it.para && podeAbrir(it.para) ? <Link to={it.para} className="hover:text-tinta hover:underline">{it.rotulo}</Link> : <span aria-current={i === itens.length - 1 ? 'page' : undefined} className={i === itens.length - 1 ? 'text-tinta-2' : undefined}>{it.rotulo}</span>}
        </span>
      ))}
    </nav>
  )
}
