/**
 * Conta de "quanto falta para subir de segmento" (plano 3.1 e roteiro 6.3):
 * a MM3 de novembro usa ago, set e out; para subir no próximo fechamento, set + out + nov > 3 × piso.
 * Ex.: Casa das Cores, 8.100 + 9.800 + X > 30.000 → X ≥ 12.101 L.
 */
import { supabase } from '@/lib/supabase'
import { todasAsLinhas } from './consulta'

export interface VolumesCliente {
  ago: number
  set: number
  out: number
  novParcial: number
  novPremium: number
  outPremium: number
}

export interface SubidaSegmento {
  mm3: number
  pisoMm3: number         // MM3 mínima do próximo nível (ex.: 10.001)
  faltamMm3: number       // pisoMm3 − MM3
  distanciaPct: number    // faltamMm3 ÷ pisoMm3
  necessarioNov: number   // litros em novembro para subir no fechamento
  acimaDeOutubro: number  // necessarioNov − outubro
  ritmoNov: number        // parcial de novembro levado a 30 dias
  faltamNoRitmo: number   // necessarioNov − ritmo (0 se o ritmo já basta)
}

const DIA_HOJE = 8
const DIAS_NOV = 30

export function calcularSubida(v: VolumesCliente, mm3AcimaDe: number): SubidaSegmento {
  const mm3 = Math.round(((v.ago + v.set + v.out) / 3) * 10) / 10
  const pisoMm3 = mm3AcimaDe + 1
  const necessarioNov = Math.floor(3 * mm3AcimaDe - v.set - v.out) + 1
  const ritmoNov = Math.round((v.novParcial / DIA_HOJE) * DIAS_NOV)
  return {
    mm3, pisoMm3, faltamMm3: pisoMm3 - mm3, distanciaPct: (pisoMm3 - mm3) / pisoMm3,
    necessarioNov, acimaDeOutubro: necessarioNov - v.out, ritmoNov, faltamNoRitmo: Math.max(0, necessarioNov - ritmoNov),
  }
}

/** Litros de ago a nov/2026 por cliente (soma dos SKUs; premium = qualidade Premium). */
export async function volumesDeClientes(ids: number[]): Promise<Map<number, VolumesCliente>> {
  const mapa = new Map<number, VolumesCliente>()
  if (ids.length === 0) return mapa
  const linhas = await todasAsLinhas<{ cliente_id: number; mes: string; litros: number; sku: { qualidade: string } | null }>((de, ate) =>
    supabase.from('venda_mensal').select('cliente_id, mes, litros, sku:sku_id(qualidade)')
      .in('cliente_id', ids).gte('mes', '2026-08-01').order('cliente_id').order('sku_id').order('mes').range(de, ate))
  ids.forEach((id) => mapa.set(id, { ago: 0, set: 0, out: 0, novParcial: 0, novPremium: 0, outPremium: 0 }))
  linhas.forEach((l) => {
    const v = mapa.get(l.cliente_id)
    if (!v) return
    const litros = Number(l.litros)
    const premium = l.sku?.qualidade === 'Premium' ? litros : 0
    const mes = l.mes.slice(5, 7)
    if (mes === '08') v.ago += litros
    if (mes === '09') v.set += litros
    if (mes === '10') { v.out += litros; v.outPremium += premium }
    if (mes === '11') { v.novParcial += litros; v.novPremium += premium }
  })
  return mapa
}
