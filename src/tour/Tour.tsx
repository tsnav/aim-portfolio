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
  return ` · parte ${mesmas.findIndex(([, i]) => i === indice) + 1} de ${mesmas.length}`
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
          <p className="text-[12px] font-semibold uppercase tracking-wide text-acento-forte">Projeto de portfólio · dados fictícios</p>
          <Dialog.Title className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em]">
            AIM<span className="text-acento">.</span> Verbas comerciais medidas pelo que trazem de volta
          </Dialog.Title>
          <div id="boas-vindas-texto" className="mt-4 flex flex-col gap-3 text-[15px] leading-relaxed text-tinta-2">
            <p>A Veltra é uma indústria de tintas fictícia que investiu <b className="text-tinta">R$ 48,2 mi</b> de janeiro a outubro de 2026 em verbas para revendas: rebates, promoções, ações de loja e adiantamentos.</p>
            <p>O AIM (Allowance &amp; Incentive Management) mostra quanto desse dinheiro volta de verdade, onde ele vaza e quem decide. É o mesmo portal visto por quatro pessoas: Diretoria, Finanças, Vendedor e o Parceiro no celular.</p>
            <p>Todos os nomes e números são sintéticos, gerados com semente fixa.</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Botao variante="primario" grande autoFocus onClick={aoComecar} icone={<Compass aria-hidden className="h-4 w-4" />}>Começar o tour (cerca de 7 min)</Botao>
            <Botao grande onClick={aoExplorar}>Explorar livre</Botao>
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
      {LINK_ESTUDO_DE_CASO && <a className="link-acento" href={LINK_ESTUDO_DE_CASO} target="_blank" rel="noreferrer">Estudo de caso</a>}
      {LINK_REPOSITORIO && <a className="link-acento" href={LINK_REPOSITORIO} target="_blank" rel="noreferrer">Código no GitHub</a>}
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
        <Compass aria-hidden className="h-4 w-4" />Tour: passo {p.passo} de {TOTAL_PASSOS}
      </button>
    )
  }
  // aria-live também mantém o cartão fora do aria-hidden que o painel lateral (modal) aplica ao resto da página
  return (
    <section aria-label="Tour guiado" aria-live="polite" className={cx(posicao, 'w-[400px] max-w-[calc(100vw-2rem)] rounded-md bg-superficie shadow-hover ring-1 ring-linha')}>
      <div className="flex items-center gap-2 border-b border-linha px-4 py-2.5">
        <Compass aria-hidden className="h-4 w-4 text-acento" />
        <p className="text-[12px] font-semibold text-tinta-2">Passo {p.passo} de {TOTAL_PASSOS}{parte(indice)} · {ROTULO_PERSONA[p.persona]}</p>
        <span className="ml-auto flex">
          <button type="button" onClick={() => setMinimizado(true)} aria-label="Minimizar o tour" className="grid h-8 w-8 place-items-center rounded-sm text-tinta-3 hover:bg-superficie-2 hover:text-tinta"><Minimize2 aria-hidden className="h-4 w-4" /></button>
          <button type="button" onClick={sair} aria-label="Sair do tour" className="grid h-8 w-8 place-items-center rounded-sm text-tinta-3 hover:bg-superficie-2 hover:text-tinta"><X aria-hidden className="h-4 w-4" /></button>
        </span>
      </div>
      <div className="max-h-[min(60vh,520px)] overflow-y-auto px-4 pb-3 pt-3">
        <h2 className="text-[16px] font-semibold leading-snug">{p.titulo}</h2>
        <p className="num mt-1 text-[20px] font-bold leading-tight text-acento-forte">{p.numero}</p>
        <p className="mt-2 text-[14px] leading-relaxed text-tinta-2">{p.texto}</p>
        <div className="mt-3 rounded-sm bg-acento-suave px-3 py-2.5 text-[13px] leading-relaxed">
          <p className="font-semibold text-acento-forte">Por que isso importa</p>
          <p className="mt-0.5 text-tinta">{p.porQue}</p>
        </div>
        {p.olhe && <p className="mt-3 text-[13px] text-tinta-2"><b className="text-tinta">Na tela:</b> {p.olhe}</p>}
        {foraDaTela && (
          <button type="button" onClick={() => void irPara(indice)} className="link-acento mt-3">Voltar para a tela deste passo</button>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-linha px-4 py-3">
        <Progresso atual={indice} />
        <span className="ml-auto flex gap-2">
          {indice > 0 && <Botao onClick={() => void irPara(indice - 1)} disabled={ocupado} aria-label="Passo anterior" icone={<ArrowLeft aria-hidden className="h-4 w-4" />}>Voltar</Botao>}
          <Botao variante="primario" onClick={() => void irPara(indice + 1)} carregando={ocupado}>
            {indice + 1 === FINAL ? 'Ver o resumo' : 'Próximo'}<ArrowRight aria-hidden className="h-4 w-4" />
          </Botao>
        </span>
      </div>
    </section>
  )
}

function Progresso({ atual }: { atual: number }) {
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {PARADAS.map((_, i) => <span key={i} className={cx('h-1.5 rounded-full', i === atual ? 'w-4 bg-acento' : i < atual ? 'w-1.5 bg-acento-medio' : 'w-1.5 bg-linha')} />)}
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
          <p className="text-[12px] font-semibold uppercase tracking-wide text-acento-forte">Fim do tour</p>
          <Dialog.Title className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em]">
            <span className="num">R$ {TOTAL_FINAL} mil</span> encontrados em 3 casos
          </Dialog.Title>
          <p id="final-texto" className="mt-2 text-[14px] text-tinta-2">A tese do tour: <b className="text-tinta">+88% no slide, +3% de verdade</b>. Nos casos abertos, este é o dinheiro a recuperar ou retido antes do pagamento, que nenhuma tela soma sozinha:</p>
          <table className="mt-4 w-full text-[14px]">
            <caption className="sr-only">Casos encontrados no tour</caption>
            <tbody>
              {CASOS_FINAIS.map((c) => (
                <tr key={c.rotulo}><td className="border-b border-linha py-2">{c.rotulo}</td><td className="num border-b border-linha py-2 text-right font-semibold">R$ {c.valor} mil</td></tr>
              ))}
              <tr><th scope="row" className="pt-2 text-left font-semibold">Total</th><td className="num pt-2 text-right text-[16px] font-bold text-acento-forte">R$ {TOTAL_FINAL} mil</td></tr>
            </tbody>
          </table>
          <p className="mt-4 text-[14px] text-tinta-2">À parte: <b className="text-tinta">R$ 171 mil</b> de perda provável no Co-Op da Vértice, se ele fosse aprovado como pedido. É perda evitada, não dinheiro a recuperar.</p>
          <div className="mt-5 rounded-sm bg-superficie-2 px-4 py-3 text-[14px]">
            <p className="font-semibold">O que eu faria a seguir</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-tinta-2">
              <li>Ligar o portal aos sistemas reais da empresa (ERP e vendas no varejo), com as mesmas regras de cálculo.</li>
              <li>Rodar as ações maiores com grupo de controle, para o ROI líquido depender menos da estimativa do volume normal.</li>
              <li>Acompanhar a perda evitada pelas devoluções da Diretoria ao longo do ano.</li>
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Botao variante="primario" grande autoFocus onClick={aoFechar}>Explorar livre</Botao>
            <Botao grande onClick={aoRever}>Rever o tour</Botao>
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
      <Compass aria-hidden className="h-4 w-4" />Tour guiado
    </button>
  )
}
