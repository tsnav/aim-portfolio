/**
 * Peças comuns da sessão Gross-to-Net: ponte em cascata com eixo livre (para recortes regionais e para a
 * ponte competência → caixa, que não cabem no eixo fixo de R$ 400 a 560 mi do componente Cascata),
 * barras horizontais simples, legenda e o recorte do perfil.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { EtapaCascata } from '@/componentes/Cascata'
import { cx } from '@/componentes/base'
import { Dica } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { brl } from '@/lib/formato'
import { LOCALE, tr } from '@/lib/idioma'
import { usePerfil } from '@/lib/sessao'
import type { Grupo } from '@/dados/gtn'

echarts.use([BarChart, GridComponent, TooltipComponent, SVGRenderer])

export const COR_GRUPO: Record<Grupo, string> = { acordos: '#A94A24', promocao: '#D69A80', compensacoes: '#B9B1A8' }
export const COR = { tinta: '#1D1B19', tinta2: '#57524C', tinta3: '#736D66', linha: '#E8E3DC', grade: '#F0ECE6' }

/** Recorte do perfil: Gerente vê a própria região (a RLS já filtra; aqui só o rótulo). */
export function useRecorte(): { regional: boolean; rotulo: string } {
  const perfil = usePerfil()
  const regional = perfil.papel === 'gerente'
  return { regional, rotulo: regional ? tr(`Região ${perfil.regiaoNome ?? ''}`, `Region ${perfil.regiaoNome ?? ''}`).trim() : tr('Todas as regiões', 'All regions') }
}

/** Piso "redondo" do eixo: abaixo do menor subtotal, para as deduções ficarem legíveis. */
function pisoDoEixo(etapas: EtapaCascata[]): number {
  const subtotais = etapas.filter((e) => e.subtotal).map((e) => e.valor)
  const menor = Math.min(...subtotais)
  const deducoes = etapas.filter((e) => !e.subtotal).reduce((s, e) => s + Math.abs(e.valor), 0)
  if (deducoes > menor * 0.5) return 0
  const passo = 10 ** Math.floor(Math.log10(menor))
  return Math.max(0, Math.floor((menor - deducoes) / passo) * passo)
}

type PonteProps = { etapas: EtapaCascata[]; rotulo: string; aoClicar?: (e: EtapaCascata) => void; altura?: number }

/** Cascata (waterfall) com eixo calculado pelos dados. Valores em R$; deduções negativas. */
export function Ponte({ etapas, rotulo, aoClicar, altura = 300 }: PonteProps) {
  const ref = useRef<HTMLDivElement>(null)
  const clique = useRef(aoClicar)
  clique.current = aoClicar

  useEffect(() => {
    if (!ref.current || etapas.length === 0) return
    const g = echarts.init(ref.current, undefined, { renderer: 'svg' })
    const piso = pisoDoEixo(etapas)
    let acumulado = 0
    const base: number[] = []
    const alt: number[] = []
    etapas.forEach((e) => {
      if (e.subtotal) { base.push(piso); alt.push(e.valor - piso); acumulado = e.valor } else {
        acumulado += e.valor; base.push(acumulado); alt.push(-e.valor)
      }
    })
    const rotulos = etapas.map((e) => (e.subtotal ? brl(e.valor) : `−${brl(-e.valor)}`))
    g.setOption({
      animation: false,
      textStyle: { fontFamily: '"Inter Variable", Inter, system-ui, sans-serif' },
      grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(29,27,25,0.04)' } },
        backgroundColor: '#fff', borderColor: COR.linha, textStyle: { color: COR.tinta, fontSize: 13 },
        formatter: (p: { dataIndex: number }[]) => `<b>${etapas[p[0].dataIndex].nome}</b><br>${rotulos[p[0].dataIndex]}`,
      },
      xAxis: {
        type: 'category', data: etapas.map((e) => e.nome), axisLine: { lineStyle: { color: COR.linha } }, axisTick: { show: false },
        axisLabel: { color: COR.tinta2, fontSize: 12, interval: 0, width: 110, overflow: 'break', lineHeight: 16 },
      },
      yAxis: {
        type: 'value', min: piso, axisLabel: { color: COR.tinta3, fontSize: 12, formatter: (v: number) => tr(`${(v / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} mi`, `${(v / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 1 })}M`) },
        splitLine: { lineStyle: { color: COR.grade } },
      },
      series: [
        { type: 'bar', stack: 'p', silent: true, itemStyle: { color: 'transparent' }, data: base, barMaxWidth: 64 },
        {
          type: 'bar', stack: 'p', barMaxWidth: 64, cursor: aoClicar ? 'pointer' : 'default',
          data: alt.map((v, i) => ({ value: v, itemStyle: { color: etapas[i].cor, borderRadius: etapas[i].subtotal ? [6, 6, 0, 0] : 4 } })),
          label: { show: true, position: 'top', distance: 6, fontSize: 13, color: COR.tinta, fontWeight: 600, formatter: (p: { dataIndex: number }) => rotulos[p.dataIndex] },
        },
      ],
    })
    g.on('click', (p) => { if (p.seriesIndex === 1) clique.current?.(etapas[p.dataIndex]) })
    const obs = new ResizeObserver(() => g.resize())
    obs.observe(ref.current)
    return () => { obs.disconnect(); g.dispose() }
  }, [etapas])

  return <div ref={ref} role="img" aria-label={rotulo} className="w-full" style={{ height: altura }} />
}

/** Texto do piso do eixo, para a legenda (eixo truncado sempre avisado). */
export function textoEixo(etapas: EtapaCascata[]): string {
  const piso = pisoDoEixo(etapas)
  return piso > 0 ? tr(`Eixo a partir de ${brl(piso)}`, `Axis starts at ${brl(piso)}`) : tr('Eixo a partir de zero', 'Axis starts at zero')
}

/** Legenda dos gráficos; cada item ganha a dica do glossário pelo rótulo (no contexto dado) ou a `dica` explícita. */
export function Legenda({ itens, contexto }: { itens: { cor: string; rotulo: string; hachura?: boolean; dica?: string }[]; contexto?: string }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-tinta-2">
      {itens.map((i) => (
        <Dica key={i.rotulo} texto={i.dica ?? explicar(i.rotulo, contexto)}>
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden className={cx('h-2.5 w-2.5 rounded-[3px]', i.hachura && 'hachura-projecao')} style={i.hachura ? undefined : { background: i.cor }} />
            {i.rotulo}
          </span>
        </Dica>
      ))}
    </div>
  )
}

/** Barra horizontal empilhada (HTML), com rótulo e partes coloridas; o texto ao lado dá os valores. */
export function BarraEmpilhada({ partes, maximo, rotulo }: { partes: { valor: number; cor: string; nome: string }[]; maximo: number; rotulo: string }) {
  return (
    <span role="img" aria-label={rotulo} className="flex h-6 w-full overflow-hidden rounded-sm bg-superficie-2">
      {partes.filter((p) => p.valor > 0).map((p) => (
        <i key={p.nome} style={{ width: `${(p.valor / (maximo || 1)) * 100}%`, background: p.cor }} />
      ))}
    </span>
  )
}

/** Linha clicável de barra horizontal com nome à esquerda e valor à direita. */
export function LinhaBarra({ nome, extra, valor, partes, maximo, ativo, aoClicar, rotulo }: {
  nome: ReactNode; extra?: ReactNode; valor: ReactNode; partes: { valor: number; cor: string; nome: string }[]
  maximo: number; ativo?: boolean; aoClicar?: () => void; rotulo: string
}) {
  const corpo = (
    <>
      <span className="flex min-w-0 flex-col"><span className={cx('truncate font-medium', ativo && 'text-acento-forte')}>{nome}</span>{extra}</span>
      <BarraEmpilhada partes={partes} maximo={maximo} rotulo={rotulo} />
      <span className="num text-right text-[13px] font-semibold">{valor}</span>
    </>
  )
  const classe = cx('grid w-full grid-cols-[minmax(120px,200px)_1fr_96px] items-center gap-3 rounded-sm px-2 py-1.5 text-left text-[14px]',
    ativo && 'bg-acento-suave')
  if (!aoClicar) return <div className={classe}>{corpo}</div>
  return <button type="button" aria-pressed={ativo} onClick={aoClicar} className={cx(classe, 'hover:bg-superficie-2')}>{corpo}</button>
}
