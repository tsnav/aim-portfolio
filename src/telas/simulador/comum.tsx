/**
 * Peças comuns do Simulador de cenários: rótulos das alavancas mexidas, diferença com seta e sinal
 * (nunca só cor), ponte de diferenças do plano ao cenário e o perfil que cria cenário.
 */
import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cx, nomeSegmento } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { brl, brlCentavos, pct } from '@/lib/formato'
import { LOCALE, tr } from '@/lib/idioma'
import type { Papel } from '@/lib/perfis'
import { SEGMENTOS, type AlavancasNormais, type Alavancas, type Segmento } from '@/dados/simulador'

/** Valores do plano atual (régua de segmentos e taxa base da campanha); a tela os recebe do banco. */
export const PADRAO_MULT: Record<Segmento, number> = { COPPER: 0.6, BRONZE: 0.8, SILVER: 1.0, GOLD: 1.2, PLATINUM: 1.4 }
export const PADRAO_DESC: Record<Segmento, number> = { COPPER: 0, BRONZE: 0.02, SILVER: 0.035, GOLD: 0.05, PLATINUM: 0.06 }

/** Quem cria, salva, duplica e compartilha (decisão S7: Gerente só lê). */
export function criaCenario(papel: Papel): boolean {
  return ['diretoria', 'financas', 'controller', 'trade', 'rgm', 'pricing'].includes(papel)
}

const fmtNum = (v: number, casas: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas })

/** Chips "Meta +5 pts", "Gold 5,5%", "3 ações" das alavancas que saem do plano atual. */
export function chipsAlavancas(a: AlavancasNormais | Alavancas | null | undefined, taxaPlano = 0.03): string[] {
  if (!a) return []
  const chips: string[] = []
  const pontos = a.pontos_meta ?? 0
  if (pontos !== 0) chips.push(`${tr('Meta', 'Target')} ${pontos > 0 ? '+' : '−'}${Math.abs(pontos)} pts`)
  if (a.taxa_base !== null && a.taxa_base !== undefined && Number(a.taxa_base) !== taxaPlano) chips.push(`${tr('Taxa base', 'Base rate')} ${fmtNum(Number(a.taxa_base) * 100, 2)}%`)
  SEGMENTOS.forEach((s) => {
    const m = a.multiplicadores?.[s]
    if (m !== undefined && Number(m) !== PADRAO_MULT[s]) chips.push(`${nomeSegmento(s)} ${fmtNum(Number(m), 1)}${tr('x no rebate', 'x on rebate')}`)
  })
  if ((a.reacao ?? 0) > 0) chips.push(`${tr('Reação', 'Response')} ${pct(a.reacao)}`)
  SEGMENTOS.forEach((s) => {
    const d = a.descontos?.[s]
    if (d !== undefined && Number(d) !== PADRAO_DESC[s]) chips.push(`${nomeSegmento(s)} ${fmtNum(Number(d) * 100, 1)}%`)
  })
  const n = a.acoes?.length ?? 0
  if (n > 0) chips.push(n === 1 ? tr('1 ação', '1 action') : tr(`${n} ações`, `${n} actions`))
  return chips
}

/** Chave da dica de um chip, pela forma do texto que chipsAlavancas monta. */
function chaveChip(chip: string): string {
  if (chip.startsWith('Meta ') || chip.startsWith('Target ')) return 'Meta'
  if (chip.startsWith('Taxa base') || chip.startsWith('Base rate')) return 'Taxa base'
  if (chip.endsWith('x no rebate') || chip.endsWith('x on rebate')) return 'Multiplicador'
  if (chip.startsWith('Reação') || chip.startsWith('Response')) return 'Reação'
  if (chip.endsWith('ação') || chip.endsWith('ações') || chip.endsWith('action') || chip.endsWith('actions')) return 'Ações'
  return 'Desconto'
}

export function ChipsAlavancas({ chips, vazio = tr('Plano atual', 'Current plan') }: { chips: string[]; vazio?: string }) {
  if (chips.length === 0) return <span className="text-[13px] text-tinta-3">{vazio}</span>
  return (
    <span className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <Dica key={c} texto={explicar(chaveChip(c), 'programa-chip')}>
          <span className="num whitespace-nowrap rounded-full bg-superficie-2 px-2 py-px text-[12px] font-medium text-tinta-2">{c}</span>
        </Dica>
      ))}
    </span>
  )
}

type Sentido = 'menor_melhor' | 'maior_melhor' | 'neutro'

/** Diferença com seta e sinal: "▲ +R$ 695 mil". Bom ou ruim depende do sentido da linha. */
export function Delta({ valor, formato = 'brl', sentido = 'neutro', zero = tr('sem mudança', 'no change') }: {
  valor: number | null | undefined; formato?: 'brl' | 'centavos' | 'pp' | 'pct' | 'num'; sentido?: Sentido; zero?: string
}) {
  const v = Number(valor ?? 0)
  const nulo = Math.abs(v) < (formato === 'brl' ? 0.5 : formato === 'num' ? 0.5 : formato === 'centavos' ? 0.005 : 0.00005)
  if (nulo) return <span className="inline-flex items-center gap-1 text-[13px] text-tinta-3"><Minus aria-hidden className="h-3.5 w-3.5" />{zero}</span>
  const texto = formato === 'brl' ? brl(v, { sinal: true })
    : formato === 'centavos' ? `${v > 0 ? '+' : '−'}${brlCentavos(Math.abs(v))}`
    : formato === 'pp' ? `${v > 0 ? '+' : '−'}${fmtNum(Math.abs(v) * 100, 2)} ${tr('p.p.', 'pp')}`
      : formato === 'pct' ? pct(v, 1, true) : `${v > 0 ? '+' : '−'}${fmtNum(Math.abs(v), 0)}`
  const bom = sentido === 'neutro' ? null : (sentido === 'menor_melhor' ? v < 0 : v > 0)
  const Icone = v > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cx('num inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold',
      bom === null ? 'text-tinta-2' : bom ? 'text-ok' : 'text-critico')}>
      <Icone aria-hidden className="h-3.5 w-3.5" />{texto}
    </span>
  )
}

export interface DegrauPonte { nome: string; valor: number; alvo?: string; nota?: string }

/**
 * Ponte do plano ao cenário em receita líquida: base, degraus de diferença (barra divergente a partir do zero)
 * e cenário. Clique no degrau rola até o bloco correspondente.
 */
export function PonteDiferencas({ base, cenario, degraus, rotulo, aoClicar }: {
  base: number; cenario: number; degraus: DegrauPonte[]; rotulo: string; aoClicar?: (d: DegrauPonte) => void
}) {
  const maior = Math.max(1, ...degraus.map((d) => Math.abs(d.valor)))
  const linha = (nome: ReactNode, valor: ReactNode, barra: ReactNode, chave: string, d?: DegrauPonte) => {
    const corpo = (
      <>
        <span className="min-w-0 text-[14px] font-medium">{nome}</span>
        <span className="relative h-6">{barra}</span>
        <span className="num text-right text-[14px] font-semibold">{valor}</span>
      </>
    )
    const classe = 'grid w-full grid-cols-[minmax(150px,220px)_1fr_120px] items-center gap-3 rounded-sm px-2 py-2 text-left'
    return d && aoClicar
      ? <button key={chave} type="button" onClick={() => aoClicar(d)} className={cx(classe, 'hover:bg-superficie-2')}>{corpo}</button>
      : <div key={chave} className={classe}>{corpo}</div>
  }
  return (
    <div role="group" aria-label={rotulo} className="divide-y divide-linha">
      {linha(<Termo contexto="programa-ponte">{tr('Receita líquida do plano', 'Plan net revenue')}</Termo>, brl(base), <span className="absolute inset-y-1 left-0 right-0 rounded-sm bg-superficie-2" />, 'base')}
      {degraus.map((d) => {
        const larg = `${(Math.abs(d.valor) / maior) * 50}%`
        const ganho = d.valor > 0
        return linha(
          <span className="flex flex-col"><Termo contexto="programa-ponte">{d.nome}</Termo>{d.nota && <span className="text-[12px] font-normal text-tinta-3">{d.nota}</span>}</span>,
          <span className={cx(Math.abs(d.valor) < 0.5 ? 'text-tinta-3' : ganho ? 'text-ok' : 'text-critico')}>{Math.abs(d.valor) < 0.5 ? 'R$ 0' : brl(d.valor, { sinal: true })}</span>,
          <>
            <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-linha" />
            {Math.abs(d.valor) >= 0.5 && (
              <span aria-hidden className={cx('absolute inset-y-1 rounded-sm', ganho ? 'bg-ok' : 'bg-critico')}
                style={ganho ? { left: '50%', width: larg } : { right: '50%', width: larg }} />
            )}
          </>,
          d.nome, d,
        )
      })}
      {linha(<b><Termo contexto="programa-ponte">{tr('Receita líquida do cenário', 'Scenario net revenue')}</Termo></b>, brl(cenario), <span className="absolute inset-y-1 left-0 right-0 rounded-sm bg-tinta/80" />, 'cenario')}
    </div>
  )
}

/** Texto curto da diferença em R$ para títulos ("economizaria R$ 407 mil", "custa R$ 695 mil"). */
export function brlAbs(v: number): string {
  return brl(Math.abs(v))
}
