/** Componentes base de apresentação do AIM (direção C "Fintech Clara"). */
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowUpRight, Check, ChevronDown, ChevronRight, Clock, Info, Inbox, Loader2, OctagonAlert, RotateCcw,
} from 'lucide-react'
import { clsx } from 'clsx'
import type { NivelPrazo } from '@/lib/datas'
import { usePodeAbrir } from '@/lib/acesso'
import { SEM_VALOR } from '@/lib/formato'
import { tr } from '@/lib/idioma'
import { Dica, Termo, textoDaDica, type FonteDica } from './Dica'

export function cx(...classes: Parameters<typeof clsx>): string {
  return clsx(...classes)
}

/* ---------------------------------------------------------------- cartão e cabeçalhos */

type CartaoProps = { children: ReactNode; className?: string; rotulo?: string }

export function Cartao({ children, className, rotulo }: CartaoProps) {
  return <section aria-label={rotulo} className={cx('cartao', className)}>{children}</section>
}

type CabecalhoCartaoProps = { titulo: ReactNode; sub?: ReactNode; acao?: ReactNode; nivel?: 2 | 3; dica?: FonteDica; contexto?: string }

/** Título com número dentro pede `dica` (ou a chave do cartão); título fixo busca a dica pelo próprio texto. */
export function CabecalhoCartao({ titulo, sub, acao, nivel = 2, dica, contexto }: CabecalhoCartaoProps) {
  const Titulo = nivel === 2 ? 'h2' : 'h3'
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Titulo className="text-[18px] leading-snug"><Termo dica={dica} contexto={contexto}>{titulo}</Termo></Titulo>
        {sub && <p className="mt-0.5 text-[13px] text-tinta-3">{sub}</p>}
      </div>
      {acao}
    </div>
  )
}

type CabecalhoPaginaProps = { titulo: ReactNode; pergunta?: string; acoes?: ReactNode; extra?: ReactNode }

/** Título da página com a pergunta que ela responde (princípio: cada tela responde uma pergunta). */
export function CabecalhoPagina({ titulo, pergunta, acoes, extra }: CabecalhoPaginaProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight tracking-[-0.028em]">{titulo}</h1>
        {pergunta && <p className="mt-2 text-[15px] text-tinta-2">{pergunta}</p>}
        {extra}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </header>
  )
}

export function LinkAcento({ para, children }: { para: string; children: ReactNode }) {
  // Sem acesso ao destino, o texto fica sem link (o clique cairia calado no Início).
  if (!usePodeAbrir()(para)) return null
  return (
    <Link to={para} className="link-acento">
      {children}
      <ChevronRight aria-hidden className="h-[15px] w-[15px]" />
    </Link>
  )
}

/* ---------------------------------------------------------------- botões */

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-acento text-white hover:bg-acento-forte disabled:bg-acento-medio',
  secundario: 'bg-superficie text-tinta shadow-[inset_0_0_0_1px_var(--c-linha)] hover:bg-superficie-2',
  fantasma: 'bg-transparent text-tinta-2 hover:bg-superficie-2 hover:text-tinta',
  perigo: 'bg-superficie text-critico shadow-[inset_0_0_0_1px_#EBC3CA] hover:bg-critico-bg',
}

type BotaoProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante
  grande?: boolean
  carregando?: boolean
  icone?: ReactNode
}

export function Botao({ variante = 'secundario', grande, carregando, icone, className, children, disabled, ...resto }: BotaoProps) {
  return (
    <button
      type="button"
      {...resto}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        grande ? 'h-[42px] px-5 text-[14px]' : 'h-[34px] px-4 text-[13px]',
        VARIANTES[variante], className,
      )}
    >
      {carregando ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : icone}
      {children}
    </button>
  )
}

type BotaoLinkProps = { para: string; variante?: Variante; grande?: boolean; icone?: ReactNode; children: ReactNode }

export function BotaoLink({ para, variante = 'secundario', grande, icone, children }: BotaoLinkProps) {
  if (!usePodeAbrir()(para)) return null
  return (
    <Link
      to={para}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-sm font-semibold transition-colors',
        grande ? 'h-[42px] px-5 text-[14px]' : 'h-[34px] px-4 text-[13px]', VARIANTES[variante],
      )}
    >
      {icone}
      {children}
    </Link>
  )
}

/* ---------------------------------------------------------------- status (sempre ícone + texto) */

export type Tom = 'ok' | 'atencao' | 'critico' | 'info' | 'neutro' | 'acento'

const TONS: Record<Tom, string> = {
  ok: 'text-ok bg-ok-bg',
  atencao: 'text-atencao bg-atencao-bg',
  critico: 'text-critico bg-critico-bg',
  info: 'text-info bg-info-bg',
  neutro: 'text-tinta-2 bg-superficie-2',
  acento: 'text-acento-forte bg-acento-suave',
}

const ICONES: Record<Tom, typeof Check> = {
  ok: Check, atencao: AlertTriangle, critico: OctagonAlert, info: Info, neutro: Clock, acento: Info,
}

type StatusBadgeProps = { tom: Tom; children: ReactNode; icone?: typeof Check; dica?: FonteDica; contexto?: string }

export function StatusBadge({ tom, children, icone, dica, contexto }: StatusBadgeProps) {
  const Icone = icone ?? ICONES[tom]
  return (
    <Dica texto={textoDaDica(dica, children, contexto)}>
      <span className={cx('inline-flex items-center gap-[5px] whitespace-nowrap rounded-full py-0.5 pl-[7px] pr-[9px] text-[12px] font-semibold', TONS[tom])}>
        <Icone aria-hidden className="h-[13px] w-[13px]" strokeWidth={2.2} />
        {children}
      </span>
    </Dica>
  )
}

export function tomDoPrazo(nivel: NivelPrazo): Tom {
  return nivel === 'critico' ? 'critico' : nivel === 'atencao' ? 'atencao' : nivel === 'ok' ? 'ok' : 'neutro'
}

export function BadgePrazo({ texto, nivel }: { texto: string; nivel: NivelPrazo }) {
  // o texto do selo muda (vence em 3 dias, vencido...); a dica é a regra do prazo, igual em todo o portal
  return <StatusBadge tom={tomDoPrazo(nivel)} icone={Clock} dica={textoDaDica(undefined, 'Prazo', 'selo')}>{texto}</StatusBadge>
}

/* ---------------------------------------------------------------- segmento */

const SEG: Record<string, { nome: string; classe: string }> = {
  PLATINUM: { nome: 'Platinum', classe: 'bg-tinta text-papel' },
  GOLD: { nome: 'Gold', classe: 'bg-[#EADBC2] text-[#5E4416]' },
  SILVER: { nome: 'Silver', classe: 'bg-[#E4E2DE] text-[#3F3B36]' },
  BRONZE: { nome: 'Bronze', classe: 'bg-[#F0DCCB] text-[#6B3A17]' },
  COPPER: { nome: 'Copper', classe: 'bg-[#F5E7DF] text-[#8A3B1B]' },
}

export function nomeSegmento(codigo: string | null | undefined): string {
  return codigo ? SEG[codigo]?.nome ?? codigo : SEM_VALOR
}

export function SeloSegmento({ codigo, grande }: { codigo: string | null | undefined; grande?: boolean }) {
  if (!codigo) return <span className="text-tinta-3">{SEM_VALOR}</span>
  const s = SEG[codigo]
  return (
    <span className={cx('inline-flex items-center rounded-full font-semibold tracking-[-0.01em]', s?.classe,
      grande ? 'px-3 py-1 text-[14px]' : 'px-2 py-px text-[12px]')}>
      {s?.nome ?? codigo}
    </span>
  )
}

/* ---------------------------------------------------------------- KPI */

type KpiCardProps = {
  rotulo: string
  valor?: ReactNode
  prefixo?: string
  comparacao?: ReactNode
  para?: string
  destaque?: boolean
  rodapeTom?: 'atencao' | 'critico'
  children?: ReactNode
  /** Texto da dica do cartão; sem ele, busca pelo rótulo no glossário (com o contexto, se houver). */
  dica?: FonteDica
  contexto?: string
}

/** KPI clicável: leva à lista filtrada (nível 2 do drill-down). */
const UNIDADES_KPI = /^(.*\d)\s(mi|mil L|mil|meses|mês|dias|months|month|days|L)$/
/** Escala colada ao número, como sai em inglês: "48.2M", "180K". */
const ESCALA_KPI = /^(.*\d)(M|K)$/

/** Separa "R$ 385,1 mil" em prefixo, número e unidade para o valor caber numa linha com a unidade menor. */
function partesValorKpi(valor: string, prefixo?: string): { pre?: string; nucleo: string; suf?: string } {
  let nucleo = valor
  let pre = prefixo
  const moeda = /^([−+]?)R\$\s(.+)$/.exec(nucleo)
  if (!pre && moeda) { pre = 'R$'; nucleo = `${moeda[1]}${moeda[2]}` }
  const unidade = UNIDADES_KPI.exec(nucleo) ?? ESCALA_KPI.exec(nucleo)
  return unidade ? { pre, nucleo: unidade[1], suf: unidade[2] } : { pre, nucleo }
}

function ValorKpi({ valor, prefixo, destaque }: { valor: ReactNode; prefixo?: string; destaque?: boolean }) {
  const p = typeof valor === 'string' ? partesValorKpi(valor, prefixo) : { pre: prefixo, nucleo: valor, suf: undefined }
  const unidade = 'text-[17px] font-medium tracking-normal text-tinta-2'
  return (
    <span className={cx('num whitespace-nowrap text-[32px] font-semibold leading-[1.05]', destaque && 'text-acento')}>
      {/* Prefixo passado pela tela mantém o espaçamento da F4; o separado do texto mantém o espaço no texto da página */}
      {prefixo ? <small className={cx('mr-1', unidade)}>{prefixo}</small> : p.pre && <><small className={unidade}>{p.pre}</small>{' '}</>}
      {p.nucleo}
      {p.suf && <>{p.suf === 'M' || p.suf === 'K' ? '' : ' '}<small className={unidade}>{p.suf}</small></>}
    </span>
  )
}

export function KpiCard({ rotulo, valor, prefixo, comparacao, para: destino, destaque, rodapeTom, children, dica, contexto }: KpiCardProps) {
  const texto = textoDaDica(dica, rotulo, contexto)
  // O cartão só vira link se o perfil abre o destino.
  const podeAbrir = usePodeAbrir()
  const para = destino && podeAbrir(destino) ? destino : undefined
  const corpo = (
    <>
      <span className="min-h-[42px] pr-8 font-medium text-tinta-2">{rotulo}</span>
      {para && (
        <span aria-hidden className="seta absolute right-5 top-5 grid h-7 w-7 place-items-center rounded-full bg-acento text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ArrowUpRight className="h-[15px] w-[15px]" />
        </span>
      )}
      {valor !== undefined && <ValorKpi valor={valor} prefixo={prefixo} destaque={destaque} />}
      {children}
      {comparacao && (
        <span className={cx('mt-auto flex flex-wrap items-center gap-1.5 border-t border-linha pt-3 text-[13px]',
          rodapeTom === 'atencao' ? 'font-medium text-atencao' : rodapeTom === 'critico' ? 'font-medium text-critico' : 'text-tinta-2')}>
          {rodapeTom === 'critico' && typeof comparacao === 'string' && <OctagonAlert aria-hidden className="h-[15px] w-[15px]" />}
          {rodapeTom === 'atencao' && typeof comparacao === 'string' && <AlertTriangle aria-hidden className="h-[15px] w-[15px]" />}
          {comparacao}
        </span>
      )}
    </>
  )
  const base = 'group relative flex flex-col gap-2 rounded-lg bg-superficie p-6 shadow-cartao'
  // a dica abre ao passar o mouse em qualquer parte do cartão (no cartão-link, também ao focar pelo teclado)
  if (!para) return <Dica texto={texto}><div className={base}>{corpo}</div></Dica>
  return (
    <Dica texto={texto}>
      <Link to={para} className={cx(base, 'transition-[box-shadow,transform] hover:-translate-y-px hover:shadow-[0_0_0_1px_var(--c-acento-medio),0_10px_24px_-12px_rgba(29,27,25,.18)]')}>
        {corpo}
      </Link>
    </Dica>
  )
}

export function GradeKpis({ children, colunas = 4 }: { children: ReactNode; colunas?: 3 | 4 | 5 | 6 }) {
  const mapa = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-3 2xl:grid-cols-6' }
  return <section aria-label={tr('Indicadores principais', 'Key metrics')} className={cx('grid gap-5 sm:grid-cols-2', mapa[colunas])}>{children}</section>
}

/** Par ROI: ingênuo ao lado do líquido, sempre os dois. */
export function ParRoi({ ingenuo, liquido, grande }: { ingenuo: string; liquido: string; grande?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="rounded-md bg-superficie-2 p-4">
        <span className="text-[13px] font-medium text-tinta-2"><Termo>{tr('Ingênuo', 'Naive')}</Termo></span>
        <div className={cx('num mt-1 font-semibold leading-tight text-tinta-2', grande ? 'text-[36px]' : 'text-[26px]')}>{ingenuo}</div>
      </div>
      <div className="rounded-md bg-acento-suave p-4">
        <span className="text-[13px] font-medium text-tinta-2"><Termo>{tr('Líquido', 'Net')}</Termo></span>
        <div className={cx('num mt-1 font-semibold leading-tight text-acento-forte', grande ? 'text-[36px]' : 'text-[26px]')}>{liquido}</div>
        {liquido.startsWith('−') && <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-critico"><OctagonAlert aria-hidden className="h-3.5 w-3.5" />{tr('ROI negativo', 'Negative ROI')}</span>}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- barra com marcos (no lugar de gauge) */

type BarraComMarcosProps = {
  valor: number
  projecao?: number
  maximo: number
  marcos?: { valor: number; rotulo: string }[]
  rotulo: string
  escala?: [string, string, string]
}

/** Marcos a menos de 20% da escala do vizinho de baixo sobem uma linha (em 320 px, 80%, 90% e 100% não colidem). */
const DISTANCIA_MINIMA_MARCOS = 0.2

export function BarraComMarcos({ valor, projecao, maximo, marcos = [], rotulo, escala }: BarraComMarcosProps) {
  const p = (v: number) => `${Math.max(0, Math.min(100, (v / maximo) * 100))}%`
  const ordenados = [...marcos].sort((a, b) => a.valor - b.valor)
  const niveis = ordenados.reduce<number[]>((acc, m, i) => {
    const perto = i > 0 && acc[i - 1] === 0 && (m.valor - ordenados[i - 1].valor) / maximo < DISTANCIA_MINIMA_MARCOS
    return [...acc, perto ? 1 : 0]
  }, [])
  const escalonado = niveis.includes(1)
  // padding (e não margem) reserva a faixa dos rótulos: não colapsa com a margem do "Ver como tabela" acima
  const reserva = ordenados.length === 0 ? 'pt-5' : escalonado ? 'pt-12' : 'pt-8'
  return (
    <div className={reserva}>
      <div role="img" aria-label={rotulo} className="relative mb-5 h-2.5 rounded-full bg-superficie-2">
        {projecao !== undefined && <span className="hachura-projecao absolute inset-y-0 left-0 rounded-full" style={{ width: p(projecao) }} />}
        <span className="absolute inset-y-0 left-0 rounded-full bg-tinta" style={{ width: p(valor) }} />
        {projecao !== undefined && <span className="absolute -bottom-1.5 -top-1.5 w-0.5 bg-acento" style={{ left: p(projecao) }} />}
        {ordenados.map((m, i) => (
          <span key={m.rotulo} className={cx('absolute -bottom-2 w-px bg-tinta-3', niveis[i] === 1 ? '-top-6' : '-top-2')} style={{ left: p(m.valor) }}>
            <span className="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium leading-4 text-tinta-3">{m.rotulo}</span>
          </span>
        ))}
      </div>
      {escala && (
        <div className="num flex justify-between text-[12px] text-tinta-3"><span>{escala[0]}</span><span>{escala[1]}</span><span>{escala[2]}</span></div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- stepper de aprovação */

export type EstadoPasso = 'feito' | 'atual' | 'futuro' | 'recusado'

export interface Passo {
  titulo: string
  detalhe: string
  estado: EstadoPasso
  selo?: ReactNode
}

export function Stepper({ passos }: { passos: Passo[] }) {
  return (
    <ol className="grid gap-y-6" style={{ gridTemplateColumns: `repeat(${passos.length}, minmax(0, 1fr))` }}>
      {passos.map((p, i) => (
        <li key={`${p.titulo}-${i}`} aria-current={p.estado === 'atual' ? 'step' : undefined} className="relative pr-4">
          {i < passos.length - 1 && (
            <span aria-hidden className={cx('absolute left-8 right-0 top-[15px] h-0.5', p.estado === 'feito' ? 'bg-tinta' : 'bg-linha')} />
          )}
          <span className={cx('relative z-[1] grid h-8 w-8 place-items-center rounded-full text-[13px] font-semibold',
            p.estado === 'feito' && 'bg-tinta text-papel',
            p.estado === 'atual' && 'bg-acento text-white shadow-[0_0_0_5px_var(--c-acento-suave)]',
            p.estado === 'futuro' && 'bg-superficie text-tinta-3 shadow-[inset_0_0_0_2px_var(--c-linha)]',
            p.estado === 'recusado' && 'bg-critico text-white')}>
            {p.estado === 'feito' ? <Check aria-hidden className="h-4 w-4" /> : <span className="num">{i + 1}</span>}
          </span>
          <h3 className={cx('mt-3 text-[14px] tracking-[-0.01em]', p.estado === 'atual' && 'text-acento-forte')}>{p.titulo}</h3>
          <p className="mt-0.5 text-[13px] text-tinta-2">{p.detalhe}</p>
          {p.selo && <div className="mt-2">{p.selo}</div>}
          <span className="sr-only">{p.estado === 'feito' ? tr('concluída', 'completed') : p.estado === 'atual' ? tr('etapa atual', 'current step') : p.estado === 'recusado' ? tr('recusada', 'rejected') : tr('a seguir', 'up next')}</span>
        </li>
      ))}
    </ol>
  )
}

/* ---------------------------------------------------------------- timeline */

export function Timeline({ itens }: { itens: { quando: string; texto: ReactNode }[] }) {
  return (
    <ol className="relative ml-1.5 border-l border-linha">
      {itens.map((it, i) => (
        <li key={i} className="relative pb-4 pl-5 last:pb-0">
          <span aria-hidden className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-tinta-3" />
          <span className="num block text-[12px] text-tinta-3">{it.quando}</span>
          <span className="text-[14px]">{it.texto}</span>
        </li>
      ))}
    </ol>
  )
}

/* ---------------------------------------------------------------- "Como calculamos" */

export function ComoCalculamos({ children, titulo = tr('Como calculamos', 'How we calculate'), aberto }: { children: ReactNode; titulo?: string; aberto?: boolean }) {
  const [abrir, setAbrir] = useState(Boolean(aberto))
  return (
    <div className="rounded-md bg-superficie-2">
      <button type="button" aria-expanded={abrir} onClick={() => setAbrir((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-[13px] font-semibold text-acento-forte">
        <ChevronDown aria-hidden className={cx('h-4 w-4 transition-transform', !abrir && '-rotate-90')} />
        {titulo}
      </button>
      {abrir && <div className="num space-y-1 px-4 pb-4 text-[13px] leading-relaxed text-tinta-2">{children}</div>}
    </div>
  )
}

/* ---------------------------------------------------------------- estados */

export function EstadoVazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-linha px-6 py-10 text-center">
      <Inbox aria-hidden className="h-6 w-6 text-tinta-3" />
      <p className="font-semibold">{titulo}</p>
      {texto && <p className="max-w-md text-[13px] text-tinta-2">{texto}</p>}
      {acao}
    </div>
  )
}

export function Carregando({ texto = tr('Carregando os dados', 'Loading data') }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-[13px] text-tinta-2">
      <Loader2 aria-hidden className="h-4 w-4 animate-spin" />{texto}
    </div>
  )
}

type ErroProps = {
  /** Detalhe técnico (mensagem do banco ou da rede): fica fechado em "Detalhes técnicos", nunca no texto principal. */
  mensagem?: string
  /** Quando houver como refazer a consulta (ex.: refetch do TanStack Query), mostra o botão "Tentar de novo". */
  aoTentarDeNovo?: () => void
}

/** Erro de carregamento: frase amigável fixa para quem usa; o detalhe técnico fica recolhido para o time. */
export function Erro({ mensagem, aoTentarDeNovo }: ErroProps) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md bg-critico-bg p-4 text-[14px] text-critico">
      <OctagonAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{tr('Não conseguimos carregar estes dados. Tente de novo; se continuar, avise o time do AIM.', 'We could not load this data. Try again; if it keeps happening, let the AIM team know.')}</p>
        {aoTentarDeNovo && (
          <button type="button" onClick={aoTentarDeNovo}
            className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-sm bg-superficie px-4 text-[13px] font-semibold text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)] hover:bg-superficie-2">
            <RotateCcw aria-hidden className="h-4 w-4" />{tr('Tentar de novo', 'Try again')}
          </button>
        )}
        {mensagem && (
          <details className="mt-3 text-[13px] text-tinta-2">
            <summary className="cursor-pointer font-medium">{tr('Detalhes técnicos (para o time)', 'Technical details (for the team)')}</summary>
            <p className="mt-1 break-words font-mono text-[12px]">{mensagem}</p>
          </details>
        )}
      </div>
    </div>
  )
}

/** Nota de rodapé de dado: [proposta] ou fonte. */
export function Nota({ children }: { children: ReactNode }) {
  return <p className="text-[12px] leading-relaxed text-tinta-3">{children}</p>
}

/* ---------------------------------------------------------------- abas (links da URL) */

export function Abas({ itens, rotulo }: { itens: { rotulo: string; ativo: boolean; aoClicar: () => void; contador?: number }[]; rotulo: string }) {
  return (
    <nav aria-label={rotulo} className="flex flex-wrap gap-1 border-b border-linha">
      {itens.map((it) => (
        <button key={it.rotulo} type="button" aria-current={it.ativo ? 'true' : undefined} onClick={it.aoClicar}
          className={cx('-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-[14px] font-medium transition-colors',
            it.ativo ? 'border-acento text-tinta' : 'border-transparent text-tinta-2 hover:text-tinta')}>
          {it.rotulo}
          {it.contador !== undefined && (
            <span className={cx('num rounded-full px-1.5 text-[12px] font-semibold', it.ativo ? 'bg-acento-suave text-acento-forte' : 'bg-superficie-2 text-tinta-2')}>{it.contador}</span>
          )}
        </button>
      ))}
    </nav>
  )
}

/** Alternador "Ver como tabela" de todo gráfico (contrato da direção C). */
export function VerComoTabela({ tabela, children, rotulo = tr('gráfico', 'chart') }: { tabela: ReactNode; children: ReactNode; rotulo?: string }) {
  const [comoTabela, setComoTabela] = useState(false)
  return (
    <div>
      {/* linha própria acima do gráfico: o link nunca divide espaço com rótulos de marcos */}
      <div className="mb-1 flex justify-end">
        {/* sem aria-pressed: o rótulo já muda com o estado (evita leitura dupla); min-h-6 dá alvo de 24 px */}
        <button type="button" className="link-acento min-h-6" onClick={() => setComoTabela((v) => !v)}>
          {comoTabela ? tr(`Ver como ${rotulo}`, `View as ${rotulo}`) : tr('Ver como tabela', 'View as table')}
        </button>
      </div>
      {comoTabela ? <div className="overflow-x-auto">{tabela}</div> : children}
    </div>
  )
}

/** Célula da tabela simples: texto, número ou nó (ex.: link para o destino da linha). */
export type CelulaTabela = ReactNode

/** Tabela simples para o modo "ver como tabela". Células aceitam ReactNode (links), além de string e number. */
export function TabelaSimples({ cabecalho, linhas, contexto }: { cabecalho: string[]; linhas: CelulaTabela[][]; contexto?: string }) {
  return (
    <table className="w-full text-[14px]">
      <thead><tr className="text-left text-[13px] text-tinta-3">{cabecalho.map((h, i) => <th key={h} scope="col" className={cx('border-b border-linha pb-2 font-medium', i > 0 && 'text-right')}><Termo contexto={contexto}>{h}</Termo></th>)}</tr></thead>
      {/* a primeira coluna é o rótulo da linha (ex.: "Comprado até hoje"): também ganha dica do glossário */}
      <tbody>{linhas.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} className={cx('border-b border-linha py-2', j > 0 && 'num text-right')}>{j === 0 && typeof c === 'string' ? <Termo contexto={contexto}>{c}</Termo> : c}</td>)}</tr>)}</tbody>
    </table>
  )
}

/** Chip de filtro ligado à URL. */
export function Chip({ ativo, children, aoClicar }: { ativo: boolean; children: ReactNode; aoClicar: () => void }) {
  return (
    <button type="button" aria-pressed={ativo} onClick={aoClicar}
      className={cx('inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors',
        ativo ? 'bg-tinta text-papel' : 'bg-superficie text-tinta-2 shadow-[inset_0_0_0_1px_var(--c-linha)] hover:bg-superficie-2')}>
      {ativo && <Check aria-hidden className="h-3.5 w-3.5" />}
      {children}
    </button>
  )
}
