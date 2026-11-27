/** Peças comuns da sessão Política Comercial (F5): rótulos, filtros ligados à URL e cascata de preço por litro. */
import { useEffect, useRef, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { AlertTriangle, ArrowUp, Check, Clock, Lock, OctagonAlert, type LucideIcon } from 'lucide-react'
import { SeloSegmento, StatusBadge, type Tom } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { useBaseFinanceiro, type StatusCarteira } from '@/dados/politica'
import { data } from '@/lib/formato'
import { EN, LOCALE, tr } from '@/lib/idioma'

echarts.use([BarChart, GridComponent, TooltipComponent, MarkLineComponent, SVGRenderer])

/** Contexto das dicas da área (glossário src/lib/glossario/politica.ts). */
export const CONTEXTO = 'politica'

/** Selo do segmento com a dica da régua (faixa de MM3, desconto, rebate e prazo); o span repassa a ref à dica. */
export function SeloComDica({ codigo, grande }: { codigo: string | null | undefined; grande?: boolean }) {
  const nome = codigo ? codigo.charAt(0) + codigo.slice(1).toLowerCase() : ''
  return <Dica texto={nome ? explicar(nome, CONTEXTO) : undefined}><span className="inline-flex"><SeloSegmento codigo={codigo} grande={grande} /></span></Dica>
}

export const ORDEM_SEGMENTOS = ['PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'COPPER'] as const

export const STATUS_CARTEIRA: Record<StatusCarteira, { rotulo: string; tom: Tom; icone: LucideIcon; cor: string }> = {
  estavel: { rotulo: tr('Estável', 'Stable'), tom: 'neutro', icone: Check, cor: '#D9D3CB' },
  perto_de_subir: { rotulo: tr('Perto de subir', 'Close to moving up'), tom: 'ok', icone: ArrowUp, cor: '#1E6E47' },
  em_risco: { rotulo: tr('Em risco', 'At risk'), tom: 'atencao', icone: AlertTriangle, cor: '#C58A2B' },
  travado: { rotulo: tr('Subida travada (título vencido)', 'Upgrade locked (past-due invoice)'), tom: 'critico', icone: Lock, cor: '#B0213A' },
  aguardando_financeiro: { rotulo: tr('Aguardando financeiro', 'Waiting on Finance'), tom: 'info', icone: Clock, cor: '#2D5A8C' },
}

export const INDICADORES = [
  { codigo: 'MIX', campo: 'mix', nome: 'Mix', desconto: 0.01 },
  { codigo: 'CRESCIMENTO', campo: 'crescimento', nome: tr('Crescimento', 'Growth'), desconto: 0.01 },
  { codigo: 'PONTUALIDADE', campo: 'pontualidade', nome: tr('Pontualidade', 'Punctuality'), desconto: 0.005 },
  { codigo: 'SELLOUT_TINTO', campo: 'sellout', nome: tr('Sell-out e tintométrico', 'Sell-out & tinting'), desconto: 0.005 },
] as const

export type CampoIndicador = (typeof INDICADORES)[number]['campo']

export const MOTIVO_EXCECAO: Record<string, string> = {
  concorrencia: tr('Concorrência documentada', 'Documented competition'),
  volume_comprometido: tr('Volume comprometido', 'Committed volume'),
  lancamento: tr('Lançamento ou entrada de linha', 'Launch or line listing'),
  giro_estoque: tr('Giro de estoque', 'Inventory turnover'),
  conta_jbp: tr('Conta com plano conjunto (JBP)', 'Account with joint plan (JBP)'),
}

export const STATUS_EXCECAO: Record<string, { rotulo: string; tom: Tom; icone?: LucideIcon }> = {
  rascunho: { rotulo: tr('Rascunho', 'Draft'), tom: 'neutro' },
  em_aprovacao: { rotulo: tr('Em aprovação', 'In approval'), tom: 'info' },
  devolvida: { rotulo: tr('Devolvida para ajuste', 'Sent back for revision'), tom: 'atencao' },
  vigente: { rotulo: tr('Vigente', 'Active'), tom: 'ok' },
  vencida: { rotulo: tr('Encerrada (venceu)', 'Ended (expired)'), tom: 'neutro' },
  encerrada: { rotulo: tr('Encerrada (contrapartida)', 'Ended (commitment)'), tom: 'neutro' },
  recusada: { rotulo: tr('Recusada', 'Rejected'), tom: 'critico', icone: OctagonAlert },
}

/** Lê e grava filtros na URL (substitui o histórico para não poluir o voltar). */
export function useFiltrosUrl() {
  const [params, setParams] = useSearchParams()
  function mudar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (valor) p.set(chave, valor); else p.delete(chave)
    setParams(p, { replace: true })
  }
  function definir(valores: Record<string, string | null>) {
    const p = new URLSearchParams(params)
    Object.entries(valores).forEach(([k, v]) => { if (v) p.set(k, v); else p.delete(k) })
    setParams(p, { replace: true })
  }
  function alternar(chave: string, valor: string) {
    mudar(chave, params.get(chave) === valor ? null : valor)
  }
  function limpar(manter: string[] = []) {
    const p = new URLSearchParams()
    manter.forEach((k) => { const v = params.get(k); if (v) p.set(k, v) })
    setParams(p, { replace: true })
  }
  return { params, mudar, definir, alternar, limpar }
}

/**
 * Linha com o corte da base externa do financeiro (pontualidade e trava de adimplência).
 * Base atrasada: aviso de que a subida fica "Aguardando financeiro" e a Pontualidade fica pendente.
 * Some quando o perfil não vê a situação da base (vendedor).
 */
export function AvisoBaseFinanceiro({ uso = tr('a trava de adimplência e a Pontualidade', 'the payment-standing lock and Punctuality') }: { uso?: string }) {
  const b = useBaseFinanceiro()
  if (!b.data) return null
  const atrasada = b.data.situacao === 'atrasada'
  return (
    <p className={`flex flex-wrap items-center gap-2 rounded-md p-3 text-[13px] ${atrasada ? 'bg-atencao-bg/60' : 'bg-superficie-2'}`}>
      {atrasada
        ? <StatusBadge tom="atencao" icone={AlertTriangle} contexto={CONTEXTO}>{tr('Base do financeiro atrasada', 'Finance file out of date')}</StatusBadge>
        : <StatusBadge tom="ok" icone={Check} contexto={CONTEXTO}>{tr('Base do financeiro em dia', 'Finance file up to date')}</StatusBadge>}
      <span>
        {EN
          ? <>{uso.charAt(0).toUpperCase() + uso.slice(1)} {uso.includes(' and ') ? 'use' : 'uses'} the external finance file: batch <b className="num">{b.data.lote}</b>, cutoff <b className="num">{data(b.data.data_corte)}</b>, received <span className="num">{data(b.data.recebido_em)}</span>.</>
          : <>{uso.charAt(0).toUpperCase() + uso.slice(1)} {uso.includes(' e ') ? 'usam' : 'usa'} a base externa do financeiro: lote <b className="num">{b.data.lote}</b>, corte de <b className="num">{data(b.data.data_corte)}</b>, recebida em <span className="num">{data(b.data.recebido_em)}</span>.</>}
        {atrasada ? ` ${b.data.alerta ?? tr('A subida de nível fica aguardando o financeiro e a Pontualidade fica pendente.', 'Tier move-ups wait on Finance and Punctuality stays pending.')}` : ''}
      </span>
    </p>
  )
}

type FiltroSelectProps = { rotulo: string; valor: string; opcoes: { valor: string; rotulo: string }[]; aoMudar: (v: string | null) => void; contexto?: string }

/** Filtro em lista suspensa com rótulo visível ("Todos" limpa). */
export function FiltroSelect({ rotulo, valor, opcoes, aoMudar, contexto = 'politica-filtro' }: FiltroSelectProps) {
  return (
    <label className="flex flex-col gap-1 text-[12px] font-medium text-tinta-3">
      <Termo contexto={contexto}>{rotulo}</Termo>
      <select value={valor} onChange={(e) => aoMudar(e.target.value || null)}
        className="h-9 min-w-[150px] rounded-sm bg-superficie px-2 text-[14px] font-normal text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
        <option value="">{tr('Todos', 'All')}</option>
        {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    </label>
  )
}

export function BarraFiltros({ children, aoLimpar, ativo }: { children: ReactNode; aoLimpar: () => void; ativo: boolean }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      {children}
      {ativo && <button type="button" className="link-acento h-9" onClick={aoLimpar}>{tr('Limpar filtros', 'Clear filters')}</button>}
    </div>
  )
}

/* ---------------------------------------------------------------- cascata de preço por litro */

export interface DegrauPreco { nome: string; valor: number; total?: boolean; cor: string }

const COR = { tinta: '#1D1B19', tinta2: '#57524C', linha: '#E8E3DC', grade: '#F0ECE6', critico: '#B0213A' }
const r2 = (v: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

type CascataPrecoProps = { degraus: DegrauPreco[]; piso?: number | null; rotulo: string; altura?: number }

/** Cascata em R$/L (lista até o líquido), com a linha do preço-piso quando quem vê pode ver custo. */
export function CascataPreco({ degraus, piso, rotulo, altura = 300 }: CascataPrecoProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const g = echarts.init(ref.current, undefined, { renderer: 'svg' })
    let acumulado = 0
    const base: number[] = []
    const alt: number[] = []
    degraus.forEach((d) => {
      if (d.total) { base.push(0); alt.push(d.valor); acumulado = d.valor } else { acumulado -= d.valor; base.push(acumulado); alt.push(d.valor) }
    })
    const lista = degraus[0]?.valor ?? 0
    const minimo = Math.max(0, Math.floor(Math.min(...degraus.filter((d) => d.total).map((d) => d.valor), piso ?? Infinity) * 0.85))
    const rotulos = degraus.map((d) => (d.total ? r2(d.valor) : `−${r2(d.valor)}`))
    g.setOption({
      animation: false,
      textStyle: { fontFamily: '"Inter Variable", Inter, system-ui, sans-serif' },
      grid: { left: 8, right: piso ? 86 : 8, top: 28, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(29,27,25,0.04)' } },
        backgroundColor: '#fff', borderColor: COR.linha, textStyle: { color: COR.tinta, fontSize: 13 },
        formatter: (p: { dataIndex: number }[]) => `<b>${degraus[p[0].dataIndex].nome}</b><br>${tr(`R$ ${rotulos[p[0].dataIndex]} por litro`, `R$ ${rotulos[p[0].dataIndex]} per liter`)}`,
      },
      xAxis: {
        type: 'category', data: degraus.map((d) => d.nome), axisLine: { lineStyle: { color: COR.linha } }, axisTick: { show: false },
        axisLabel: { color: COR.tinta2, fontSize: 12, interval: 0, width: 90, overflow: 'break', lineHeight: 15 },
      },
      yAxis: { type: 'value', min: minimo, max: Math.ceil(lista * 1.04), axisLabel: { color: '#736D66', fontSize: 12, formatter: (v: number) => r2(v) }, splitLine: { lineStyle: { color: COR.grade } } },
      series: [
        { type: 'bar', stack: 'p', silent: true, itemStyle: { color: 'transparent' }, data: base, barMaxWidth: 56 },
        {
          type: 'bar', stack: 'p', barMaxWidth: 56,
          data: alt.map((v, i) => ({ value: v, itemStyle: { color: degraus[i].cor, borderRadius: degraus[i].total ? [6, 6, 0, 0] : 4 } })),
          label: { show: true, position: 'top', distance: 6, fontSize: 13, color: COR.tinta, fontWeight: 600, formatter: (p: { dataIndex: number }) => rotulos[p.dataIndex] },
          markLine: piso ? {
            symbol: 'none', silent: true, lineStyle: { color: COR.critico, type: 'dashed', width: 1.5 },
            label: { position: 'end', color: COR.critico, fontWeight: 600, fontSize: 12, formatter: tr(`piso R$ ${r2(piso)}`, `floor R$ ${r2(piso)}`) },
            data: [{ yAxis: piso }],
          } : undefined,
        },
      ],
    })
    const obs = new ResizeObserver(() => g.resize())
    obs.observe(ref.current)
    return () => { obs.disconnect(); g.dispose() }
  }, [degraus, piso])
  return <div ref={ref} role="img" aria-label={rotulo} style={{ height: altura }} className="w-full" />
}

/** Barra horizontal empilhada simples (status nunca só por cor: a legenda e o VerComoTabela dão o texto). */
export function BarraPartes({ partes, maximo, rotulo }: { partes: { valor: number; cor: string; nome: string }[]; maximo: number; rotulo: string }) {
  return (
    <span role="img" aria-label={rotulo} className="flex h-5 overflow-hidden rounded-sm bg-superficie-2">
      {partes.map((p) => <i key={p.nome} title={`${p.nome}: ${p.valor}`} style={{ width: `${(p.valor / (maximo || 1)) * 100}%`, background: p.cor }} />)}
    </span>
  )
}

export function Legenda({ itens, contexto = CONTEXTO }: { itens: { cor: string; rotulo: string }[]; contexto?: string }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-tinta-2">
      {itens.map((i) => <Dica key={i.rotulo} texto={explicar(i.rotulo, contexto)}><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: i.cor }} />{i.rotulo}</span></Dica>)}
    </div>
  )
}

export function Rotulo({ titulo, children, contexto = CONTEXTO }: { titulo: string; children: ReactNode; contexto?: string }) {
  return <div className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo contexto={contexto}>{titulo}</Termo></span><b className="num block text-[18px]">{children}</b></div>
}
