/**
 * Camada do recrutador (versão de portfólio): boas-vindas na primeira visita, tour guiado em cartão flutuante
 * e cartão final com a soma dos casos. O tour troca a persona e abre a tela de cada parada; a parada atual
 * fica no localStorage, para sobreviver a recarregar a página.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, ArrowRight, Compass, Minimize2, X } from 'lucide-react'
import { Botao, cx } from '@/componentes/base'
import { useSessao } from '@/lib/sessao'
import { EN, tr } from '@/lib/idioma'
import { BASE } from '@/lib/base'
import { CHAVE_ANTERIOR } from '@/shell/SeletorPerfil'
import { CASOS_FINAIS, PARADAS, ROTULO_PERSONA, TOTAL_FINAL } from './paradas'
import { AUTORIA, LINK_ESTUDO_DE_CASO, LINK_SITE_AUTOR, LINK_REPOSITORIO } from './links'

const CHAVE_PARADA = 'aim-tour-parada'
const CHAVE_BOAS_VINDAS = 'aim-boas-vindas'
const CHAVE_MINIMIZADO = 'aim-tour-minimizado'
const LARGURA_CELULAR = 640
/** Índice do cartão final (depois da última parada). */
const FINAL = PARADAS.length
const TOTAL_PASSOS = Math.max(...PARADAS.map((p) => p.passo))

/** " · parte 2 de 3" quando o passo tem mais de uma parada; vazio quando tem uma só. */
function parte(indice: number): string {
  const mesmas = PARADAS.map((p, i) => [p.passo, i] as const).filter(([passo]) => passo === PARADAS[indice].passo)
  if (mesmas.length < 2) return ''
  const n = mesmas.findIndex(([, i]) => i === indice) + 1
  return tr(` · parte ${n} de ${mesmas.length}`, ` · part ${n} of ${mesmas.length}`)
}

function ler(chave: string): string | null {
  try { return window.localStorage.getItem(chave) } catch { return null }
}
function gravar(chave: string, valor: string | null): void {
  try {
    if (valor === null) window.localStorage.removeItem(chave)
    else window.localStorage.setItem(chave, valor)
  } catch { /* armazenamento indisponível: o tour vale só nesta visita */ }
}
function paradaGuardada(): number | null {
  const n = Number(ler(CHAVE_PARADA))
  return ler(CHAVE_PARADA) !== null && Number.isInteger(n) && n >= 0 && n <= FINAL ? n : null
}

interface ValorTour {
  parada: number | null
  ocupado: boolean
  irPara: (indice: number) => Promise<void>
  sair: () => void
}

const TourContexto = createContext<ValorTour | null>(null)

function useTour(): ValorTour {
  const v = useContext(TourContexto)
  if (!v) throw new Error('useTour fora do ProvedorTour')
  return v
}

export function ProvedorTour({ children }: { children: ReactNode }) {
  const { perfil } = useSessao()
  const navegar = useNavigate()
  const [parada, setParada] = useState<number | null>(paradaGuardada)
  const [ocupado, setOcupado] = useState(false)
  const [boasVindas, setBoasVindas] = useState(() => ler(CHAVE_BOAS_VINDAS) === null)

  const irPara = useCallback(async (indice: number) => {
    setParada(indice)
    gravar(CHAVE_PARADA, String(indice))
    const p = PARADAS[indice]
    if (!p) return
    if (!perfil || perfil.persona.chave === p.persona) {
      navegar(p.rota)
      return
    }
    // Troca de persona: recarrega a tela já com a persona certa (?como=). Trocar em memória e navegar
    // em seguida disputa com o redirecionamento dos shells, que manda para o Início quando a tela
    // atual não é do novo perfil. A parada fica no localStorage e o cartão volta depois da recarga.
    setOcupado(true)
    // o botão "Voltar ao AIM" do portal do parceiro volta para quem estava antes
    if (p.persona === 'cliente') {
      try { window.sessionStorage.setItem(CHAVE_ANTERIOR, perfil.persona.chave) } catch { /* sem armazenamento */ }
    }
    const url = new URL(p.rota, window.location.origin)
    url.searchParams.set('como', p.persona)
    // o site pode estar num subcaminho (BASE_URL); a rota da parada é relativa a ele
    window.location.assign(`${BASE}${url.pathname}${url.search}`)
  }, [perfil, navegar])

  const sair = useCallback(() => {
    setParada(null)
    gravar(CHAVE_PARADA, null)
  }, [])

  function fecharBoasVindas() {
    gravar(CHAVE_BOAS_VINDAS, 'vista')
    setBoasVindas(false)
  }

  const valor = useMemo<ValorTour>(() => ({ parada, ocupado, irPara, sair }), [parada, ocupado, irPara, sair])

  return (
    <TourContexto.Provider value={valor}>
      {children}
      {parada !== null && parada < FINAL && <CartaoParada indice={parada} />}
      <CartaoFinal aberto={parada === FINAL} aoFechar={sair} aoRever={() => void irPara(0)} />
      <BoasVindas aberto={boasVindas && parada === null}
        aoComecar={() => { fecharBoasVindas(); void irPara(0) }} aoExplorar={fecharBoasVindas} />
    </TourContexto.Provider>
  )
}

/* ---------------------------------------------------------------- boas-vindas */

const MODAL = 'fixed left-1/2 top-1/2 z-[80] max-h-[calc(100vh-2rem)] w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-superficie p-6 shadow-hover ring-1 ring-linha md:p-8'
const FUNDO = 'fixed inset-0 z-[80]'
/** Fundo escurecido com a cor da tinta (--c-tinta) a 45%. */
const COR_FUNDO = { backgroundColor: 'rgba(29, 27, 25, 0.45)' }

function BoasVindas({ aberto, aoComecar, aoExplorar }: { aberto: boolean; aoComecar: () => void; aoExplorar: () => void }) {
  return (
    <Dialog.Root open={aberto} onOpenChange={(v) => { if (!v) aoExplorar() }}>
      <Dialog.Portal>
        <Dialog.Overlay className={FUNDO} style={COR_FUNDO} />
        <Dialog.Content className={MODAL} aria-describedby="boas-vindas-texto">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-acento-forte">{tr('Projeto de portfólio · dados fictícios', 'Portfolio project · fictional data')}</p>
          <Dialog.Title className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em]">
            AIM<span className="text-acento">.</span> {tr('Verbas comerciais medidas pelo que trazem de volta', 'Trade spend measured by what it brings back')}
          </Dialog.Title>
          <div id="boas-vindas-texto" className="mt-4 flex flex-col gap-3 text-[15px] leading-relaxed text-tinta-2">
            {EN ? (
              <>
                <p>Veltra is a fictional paint manufacturer that spent <b className="text-tinta">R$ 48.2M</b> from January to October 2026 on trade spend with its customers: rebates, promotions, in-store actions and advances.</p>
                <p>AIM (Allowance &amp; Incentive Management) shows how much of that money really comes back, where it leaks and who decides. It is the same portal seen by four people: Leadership, Finance, Sales rep and the Partner on mobile.</p>
                <p>All names and numbers are synthetic, generated with a fixed seed.</p>
                <p>Amounts are in Brazilian reais (R$).</p>
              </>
            ) : (
              <>
                <p>A Veltra é uma indústria de tintas fictícia que investiu <b className="text-tinta">R$ 48,2 mi</b> de janeiro a outubro de 2026 em verbas para revendas: rebates, promoções, ações de loja e adiantamentos.</p>
                <p>O AIM (Allowance &amp; Incentive Management) mostra quanto desse dinheiro volta de verdade, onde ele vaza e quem decide. É o mesmo portal visto por quatro pessoas: Diretoria, Finanças, Vendedor e o Parceiro no celular.</p>
                <p>Todos os nomes e números são sintéticos, gerados com semente fixa.</p>
              </>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Botao variante="primario" grande autoFocus onClick={aoComecar} icone={<Compass aria-hidden className="h-4 w-4" />}>{tr('Começar o tour (cerca de 7 min)', 'Start the tour (about 7 min)')}</Botao>
            <Botao grande onClick={aoExplorar}>{tr('Explorar livre', 'Explore freely')}</Botao>
          </div>
          <LinksDoProjeto className="mt-5" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function LinksDoProjeto({ className }: { className?: string }) {
  if (!AUTORIA && !LINK_ESTUDO_DE_CASO && !LINK_REPOSITORIO && !LINK_SITE_AUTOR) return null
  return (
    <div className={className}>
    {AUTORIA && <p className="text-[13px] text-tinta-2">{AUTORIA}</p>}
    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
      {LINK_ESTUDO_DE_CASO && <a className="link-acento" href={LINK_ESTUDO_DE_CASO} target="_blank" rel="noreferrer">{tr('Estudo de caso', 'Case study')}</a>}
      {LINK_REPOSITORIO && <a className="link-acento" href={LINK_REPOSITORIO} target="_blank" rel="noreferrer">{tr('Código no GitHub', 'Code on GitHub')}</a>}
      {LINK_SITE_AUTOR && <a className="link-acento" href={LINK_SITE_AUTOR} target="_blank" rel="noreferrer">thalesnavarro.com</a>}
    </p>
    </div>
  )
}

/* ---------------------------------------------------------------- cartão da parada */

function CartaoParada({ indice }: { indice: number }) {
  const { irPara, sair, ocupado } = useTour()
  const local = useLocation()
  const { perfil } = useSessao()
  // no celular o cartão começa minimizado, para não cobrir a tela; a escolha do visitante fica guardada
  const [minimizado, setMinimizadoEstado] = useState(() => {
    const guardado = ler(CHAVE_MINIMIZADO)
    return guardado === null ? window.innerWidth < LARGURA_CELULAR : guardado === '1'
  })
  function setMinimizado(v: boolean) {
    setMinimizadoEstado(v)
    gravar(CHAVE_MINIMIZADO, v ? '1' : '0')
  }
  const p = PARADAS[indice]

  const caminho = p.rota.split('?')[0]
  const foraDaTela = !ocupado && (local.pathname !== caminho || perfil?.persona.chave !== p.persona)
  // à esquerda, para não cobrir os painéis laterais (abrem à direita); no portal do parceiro,
  // o cartão sobe acima da barra de baixo do celular
  const parceiro = local.pathname.startsWith('/parceiro')
  // pointer-events-auto: o cartão continua clicável com um painel lateral (modal) aberto; clicar nele fecha o painel
  const posicao = cx('pointer-events-auto fixed left-4 z-[60] lg:bottom-4', parceiro ? 'bottom-[92px]' : 'bottom-4')

  if (minimizado) {
    return (
      <button type="button" aria-live="polite" onClick={() => setMinimizado(false)} className={cx(posicao, 'flex items-center gap-2 rounded-full bg-tinta px-4 py-2.5 text-[13px] font-semibold text-papel shadow-hover')}>
        <Compass aria-hidden className="h-4 w-4" />{tr(`Tour: passo ${p.passo} de ${TOTAL_PASSOS}`, `Tour: step ${p.passo} of ${TOTAL_PASSOS}`)}
      </button>
    )
  }
  // aria-live também mantém o cartão fora do aria-hidden que o painel lateral (modal) aplica ao resto da página
  return (
    <section aria-label={tr('Tour guiado', 'Guided tour')} aria-live="polite" className={cx(posicao, 'w-[400px] max-w-[calc(100vw-2rem)] rounded-md bg-superficie shadow-hover ring-1 ring-linha')}>
      <div className="flex items-center gap-2 border-b border-linha px-4 py-2.5">
        <Compass aria-hidden className="h-4 w-4 text-acento" />
        <p className="text-[12px] font-semibold text-tinta-2">{tr(`Passo ${p.passo} de ${TOTAL_PASSOS}`, `Step ${p.passo} of ${TOTAL_PASSOS}`)}{parte(indice)} · {ROTULO_PERSONA[p.persona]}</p>
        <span className="ml-auto flex">
          <button type="button" onClick={() => setMinimizado(true)} aria-label={tr('Minimizar o tour', 'Minimize the tour')} className="grid h-8 w-8 place-items-center rounded-sm text-tinta-3 hover:bg-superficie-2 hover:text-tinta"><Minimize2 aria-hidden className="h-4 w-4" /></button>
          <button type="button" onClick={sair} aria-label={tr('Sair do tour', 'Exit the tour')} className="grid h-8 w-8 place-items-center rounded-sm text-tinta-3 hover:bg-superficie-2 hover:text-tinta"><X aria-hidden className="h-4 w-4" /></button>
        </span>
      </div>
      <div className="max-h-[min(60vh,520px)] overflow-y-auto px-4 pb-3 pt-3">
        <h2 className="text-[16px] font-semibold leading-snug">{p.titulo}</h2>
        <p className="num mt-1 text-[20px] font-bold leading-tight text-acento-forte">{p.numero}</p>
        <p className="mt-2 text-[14px] leading-relaxed text-tinta-2">{p.texto}</p>
        <div className="mt-3 rounded-sm bg-acento-suave px-3 py-2.5 text-[13px] leading-relaxed">
          <p className="font-semibold text-acento-forte">{tr('Por que isso importa', 'Why it matters')}</p>
          <p className="mt-0.5 text-tinta">{p.porQue}</p>
        </div>
        {p.olhe && <p className="mt-3 text-[13px] text-tinta-2"><b className="text-tinta">{tr('Na tela:', 'On screen:')}</b> {p.olhe}</p>}
        {foraDaTela && (
          <button type="button" onClick={() => void irPara(indice)} className="link-acento mt-3">{tr('Voltar para a tela deste passo', "Back to this step's screen")}</button>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-linha px-4 py-3">
        <Progresso atual={indice} />
        <span className="ml-auto flex gap-2">
          {indice > 0 && <Botao onClick={() => void irPara(indice - 1)} disabled={ocupado} aria-label={tr('Passo anterior', 'Previous step')} icone={<ArrowLeft aria-hidden className="h-4 w-4" />}>{tr('Voltar', 'Back')}</Botao>}
          <Botao variante="primario" onClick={() => void irPara(indice + 1)} carregando={ocupado}>
            {indice + 1 === FINAL ? tr('Ver o resumo', 'See the summary') : tr('Próximo', 'Next')}<ArrowRight aria-hidden className="h-4 w-4" />
          </Botao>
        </span>
      </div>
    </section>
  )
}

/** Um ponto por passo do roteiro (não por parada); o passo atual fica em destaque. */
function Progresso({ atual }: { atual: number }) {
  const passoAtual = PARADAS[atual].passo
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {Array.from({ length: TOTAL_PASSOS }, (_, i) => i + 1).map((passo) => <span key={passo} className={cx('h-1.5 rounded-full', passo === passoAtual ? 'w-4 bg-acento' : passo < passoAtual ? 'w-1.5 bg-acento-medio' : 'w-1.5 bg-linha')} />)}
    </span>
  )
}

/* ---------------------------------------------------------------- cartão final */

function CartaoFinal({ aberto, aoFechar, aoRever }: { aberto: boolean; aoFechar: () => void; aoRever: () => void }) {
  return (
    <Dialog.Root open={aberto} onOpenChange={(v) => { if (!v) aoFechar() }}>
      <Dialog.Portal>
        <Dialog.Overlay className={FUNDO} style={COR_FUNDO} />
        <Dialog.Content className={MODAL} aria-describedby="final-texto">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-acento-forte">{tr('Fim do tour', 'End of tour')}</p>
          <Dialog.Title className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em]">
            {tr('+88% na apresentação, +3% de verdade', '+88% on the slide, +3% in reality')}
          </Dialog.Title>
          <p id="final-texto" className="mt-2 text-[14px] text-tinta-2">
            {tr('Nos três casos abertos abaixo, este é o dinheiro a recuperar ou retido antes do pagamento, um total que nenhuma tela mostra sozinha:',
              'Across the three open cases below, this is money to recover or hold before payment, a total no single screen shows:')}
          </p>
          <table className="mt-4 w-full text-[14px]">
            <caption className="sr-only">{tr('Casos encontrados no tour', 'Cases found in the tour')}</caption>
            <tbody>
              {CASOS_FINAIS.map((c) => (
                <tr key={c.rotulo}><td className="border-b border-linha py-2">{c.rotulo}</td><td className="num border-b border-linha py-2 text-right font-semibold">{tr(`R$ ${c.valor} mil`, `R$ ${c.valor}K`)}</td></tr>
              ))}
              <tr><th scope="row" className="pt-2 text-left font-semibold">Total</th><td className="num pt-2 text-right text-[16px] font-bold text-acento-forte">{tr(`R$ ${TOTAL_FINAL} mil`, `R$ ${TOTAL_FINAL}K`)}</td></tr>
            </tbody>
          </table>
          <p className="mt-4 text-[14px] text-tinta-2">
            {EN
              ? <>Separately: <b className="text-tinta">R$ 171K</b> of likely loss on the Vértice Co-Op, had it been approved as requested. That is a loss avoided, not money to recover.</>
              : <>À parte: <b className="text-tinta">R$ 171 mil</b> de perda provável no Co-Op da Vértice, se ele fosse aprovado como pedido. É perda evitada, não dinheiro a recuperar.</>}
          </p>
          <div className="mt-5 rounded-sm bg-superficie-2 px-4 py-3 text-[14px]">
            <p className="font-semibold">{tr('O que eu faria a seguir', 'What I would do next')}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-tinta-2">
              <li>{tr('Ligar o portal aos sistemas reais da empresa (ERP e vendas no varejo), com as mesmas regras de cálculo.', "Connect the portal to the company's real systems (ERP and retail sell-out), with the same calculation rules.")}</li>
              <li>{tr('Rodar as ações maiores com grupo de controle, para o ROI líquido depender menos da estimativa do volume normal.', 'Run the larger actions with a control group, so net ROI depends less on the baseline estimate.')}</li>
              <li>{tr('Acompanhar a perda evitada pelas devoluções da Diretoria ao longo do ano.', 'Track the loss avoided when Leadership sends actions back, over the year.')}</li>
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Botao variante="primario" grande autoFocus onClick={aoFechar}>{tr('Explorar livre', 'Explore freely')}</Botao>
            <Botao grande onClick={aoRever}>{tr('Rever o tour', 'Replay the tour')}</Botao>
          </div>
          <LinksDoProjeto className="mt-5" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ---------------------------------------------------------------- botão da barra superior */

export function BotaoTour({ claro }: { claro?: boolean }) {
  const { parada, irPara } = useTour()
  if (parada !== null && parada < FINAL) return null
  return (
    <button type="button" onClick={() => void irPara(0)}
      className={cx('flex h-[38px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[13px] font-semibold', claro ? 'text-acento-medio underline underline-offset-2' : 'text-acento hover:bg-superficie-2')}>
      <Compass aria-hidden className="h-4 w-4" />{tr('Tour guiado', 'Guided tour')}
    </button>
  )
}
