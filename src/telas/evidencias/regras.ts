/** Regras de tela da Central de Evidências: prazo em dias úteis e faixa de risco pela nota. */
import { NOTA, type EvidenciaLinha } from '@/dados/evidencias'
import { dataCurta } from '@/lib/formato'
import { prazoSla, type Prazo } from '@/lib/datas'

const PRAZO_UTEIS = { enviada: 5, suspeita: 10 } as const

/** Prazo da análise em dias úteis (o banco já desconta fins de semana e feriados). */
export function prazoEvidencia(e: EvidenciaLinha): Prazo {
  if (e.status === 'ajuste') {
    const p = prazoSla(e.prazo_parceiro)
    return { texto: `parceiro ${p.texto}`, nivel: p.nivel === 'critico' ? 'critico' : 'neutro' }
  }
  if (!['enviada', 'suspeita'].includes(e.status) || e.dias_uteis_em_analise === null) return { texto: 'decidida', nivel: 'ok' }
  const restam = PRAZO_UTEIS[e.status as 'enviada' | 'suspeita'] - e.dias_uteis_em_analise
  if (restam < 0) return { texto: `atrasada ${-restam} ${restam === -1 ? 'dia útil' : 'dias úteis'}`, nivel: 'critico' }
  if (restam === 0) return { texto: 'vence hoje', nivel: 'critico' }
  return { texto: `${restam} ${restam === 1 ? 'dia útil' : 'dias úteis'} · até ${dataCurta(e.prazo_analise)}`, nivel: restam <= 1 ? 'atencao' : 'neutro' }
}

export function faixaRisco(nota: number | null): string | null {
  if (nota === null) return null
  return nota >= NOTA.conforme ? 'conforme' : nota >= NOTA.revisao ? 'revisao' : 'risco'
}

