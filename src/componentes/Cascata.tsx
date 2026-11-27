/**
 * Cascata gross-to-net (ECharts waterfall), igual à direção C: série transparente como base,
 * eixo a partir de R$ 400 mi com marca de quebra nas barras de total. Clique na barra filtra a lista.
 */
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, GraphicComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { milhoes } from '@/lib/formato'
import { tr } from '@/lib/idioma'
import { TabelaSimples } from './base'

echarts.use([BarChart, GridComponent, TooltipComponent, GraphicComponent, SVGRenderer])

export interface EtapaCascata {
  nome: string
  valor: number // R$; deduções negativas
  subtotal?: boolean
  cor: string
  destino?: string
}

const COR = { tinta: '#1D1B19', tinta2: '#57524C', linha: '#E8E3DC', grade: '#F0ECE6' }
const PISO = 400 // eixo começa em R$ 400 mi

/** Valor da etapa em R$ mi, com sinal de menos nas deduções: "548,2" ou "−31,4". */
export function valorDaEtapa(e: EtapaCascata): string {
  return e.subtotal ? milhoes(e.valor) : `−${milhoes(-e.valor)}`
}

type TabelaCascataProps = { etapas: EtapaCascata[]; cabecalho?: [string, string] }

/**
 * Alternativa em tabela da cascata ("Ver como tabela"): a etapa com `destino` vira link para a mesma tela
 * que o clique na barra abriria, então quem usa teclado ou leitor de tela chega ao mesmo detalhe.
 */
export function TabelaCascata({ etapas, cabecalho = [tr('Etapa', 'Step'), tr('R$ mi', 'R$ M')] }: TabelaCascataProps) {
  const linhas = etapas.map((e) => [
    e.destino
      ? <Link to={e.destino} className={e.subtotal ? 'font-semibold underline underline-offset-[3px] hover:text-acento' : 'underline underline-offset-[3px] hover:text-acento'}>{e.nome}</Link>
      : <span className={e.subtotal ? 'font-semibold' : undefined}>{e.nome}</span>,
    valorDaEtapa(e),
  ])
  return <TabelaSimples cabecalho={cabecalho} linhas={linhas} />
}

type CascataProps = { etapas: EtapaCascata[]; rotulo: string; aoClicar?: (etapa: EtapaCascata) => void }

function zigue(x0: number, x1: number, yc: number, desloc: number): number[][] {
  const pts: number[][] = []
  for (let x = x0, k = 0; x <= x1 + 0.01; x += 3, k += 1) pts.push([x, yc + desloc + (k % 2 ? 2 : -2)])
  return pts
}

function marcarEixoTruncado(g: echarts.ECharts, totais: number[]) {
  try {
    desenharQuebra(g, totais)
  } catch {
    // API interna do ECharts indisponível: o gráfico segue sem a marca de quebra
  }
}

function desenharQuebra(g: echarts.ECharts, totais: number[]) {
  const modelo = (g as unknown as { getModel: () => { getSeriesByIndex: (i: number) => { getData: () => { getItemLayout: (i: number) => { x: number; width: number } } }; getComponent: (n: string) => { coordinateSystem: { getRect: () => { x: number } } } } }).getModel()
  const dados = modelo.getSeriesByIndex(1).getData()
  const area = modelo.getComponent('grid').coordinateSystem.getRect()
  const y = (g.convertToPixel({ yAxisIndex: 0 }, PISO) as number) - 12
  const quebra = (x0: number, x1: number, traco: boolean) => {
    const alto = zigue(x0, x1, y, -3)
    const baixo = zigue(x0, x1, y, 3)
    const el: object[] = [{ type: 'polygon', silent: true, z: 100, shape: { points: alto.concat([...baixo].reverse()) }, style: { fill: '#FFFFFF' } }]
    if (traco) {
      el.push({ type: 'polyline', silent: true, z: 101, shape: { points: alto }, style: { stroke: COR.tinta2, lineWidth: 1.25, fill: null } })
      el.push({ type: 'polyline', silent: true, z: 101, shape: { points: baixo }, style: { stroke: COR.tinta2, lineWidth: 1.25, fill: null } })
    }
    return el
  }
  let elementos: object[] = []
  totais.forEach((i) => {
    const l = dados.getItemLayout(i)
    elementos = elementos.concat(quebra(Math.min(l.x, l.x + l.width) - 2, Math.max(l.x, l.x + l.width) + 2, false))
  })
  elementos = elementos.concat(quebra(area.x - 6, area.x + 6, true))
  g.setOption({ graphic: elementos }, { replaceMerge: ['graphic'] })
}

export function Cascata({ etapas, rotulo, aoClicar }: CascataProps) {
  const ref = useRef<HTMLDivElement>(null)
  const clique = useRef(aoClicar)
  clique.current = aoClicar

  useEffect(() => {
    if (!ref.current) return
    const g = echarts.init(ref.current, undefined, { renderer: 'svg' })
    let acumulado = 0
    const base: number[] = []
    const altura: number[] = []
    etapas.forEach((e) => {
      const v = e.valor / 1_000_000
      if (e.subtotal) { base.push(0); altura.push(v); acumulado = v } else { acumulado += v; base.push(acumulado); altura.push(-v) }
    })
    const rotulos = etapas.map(valorDaEtapa)
    g.setOption({
      animation: false,
      textStyle: { fontFamily: '"Inter Variable", Inter, system-ui, sans-serif' },
      grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(29,27,25,0.04)' } },
        backgroundColor: '#fff', borderColor: COR.linha, textStyle: { color: COR.tinta, fontSize: 13 },
        formatter: (p: { dataIndex: number }[]) => `<b>${etapas[p[0].dataIndex].nome}</b><br>${tr(`R$ ${rotulos[p[0].dataIndex]} mi`, `R$ ${rotulos[p[0].dataIndex]}M`)}`,
      },
      xAxis: {
        type: 'category', data: etapas.map((e) => e.nome), axisLine: { lineStyle: { color: COR.linha } }, axisTick: { show: false },
        axisLabel: { color: COR.tinta2, fontSize: 12, interval: 0, width: 110, overflow: 'break', lineHeight: 16 },
      },
      yAxis: { type: 'value', min: PISO, max: 560, interval: 40, axisLabel: { color: '#6B655E', fontSize: 12 }, splitLine: { lineStyle: { color: COR.grade } } },
      series: [
        { type: 'bar', stack: 'g2n', silent: true, itemStyle: { color: 'transparent' }, data: base, barWidth: 56 },
        {
          type: 'bar', stack: 'g2n', barWidth: 56, cursor: aoClicar ? 'pointer' : 'default',
          data: altura.map((v, i) => ({ value: v, itemStyle: { color: etapas[i].cor, borderRadius: etapas[i].subtotal ? [6, 6, 0, 0] : 4 } })),
          label: { show: true, position: 'top', distance: 6, fontSize: 13, color: COR.tinta, fontWeight: 600, formatter: (p: { dataIndex: number }) => rotulos[p.dataIndex] },
        },
      ],
    })
    const totais = etapas.map((e, i) => (e.subtotal ? i : -1)).filter((i) => i >= 0)
    marcarEixoTruncado(g, totais)
    g.on('click', (p) => { if (p.seriesIndex === 1) clique.current?.(etapas[p.dataIndex]) })
    const obs = new ResizeObserver(() => { g.resize(); marcarEixoTruncado(g, totais) })
    obs.observe(ref.current)
    return () => { obs.disconnect(); g.dispose() }
  }, [etapas])

  return <div ref={ref} role="img" aria-label={rotulo} className="h-[320px] w-full" />
}
