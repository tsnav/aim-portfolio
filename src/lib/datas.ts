/** Datas fixas do mockup: "hoje" é 08/11/2026 e o período padrão é jan a out/2026. */
import { tr } from './idioma'

export const HOJE = '2026-11-08'
export const PERIODO_INICIO = '2026-01-01'
export const PERIODO_FIM = '2026-10-31'
export const PERIODO_ROTULO = tr('Jan a Out 2026', 'Jan to Oct 2026')
export const CAMPANHA_ATIVA = 'q4-2026-volume-premium'

const DIA_MS = 86_400_000

function utc(iso: string): number {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}

/** Dias corridos de `de` até `ate` (positivo se `ate` é depois). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((utc(ate) - utc(de)) / DIA_MS)
}

export function somarDias(iso: string, dias: number): string {
  return new Date(utc(iso) + dias * DIA_MS).toISOString().slice(0, 10)
}

export type NivelPrazo = 'critico' | 'atencao' | 'neutro' | 'ok'

export interface Prazo {
  texto: string
  nivel: NivelPrazo
}

/** Texto de SLA a partir da data-limite: "vence hoje", "vence em 2 dias", "atrasado 1 dia". */
export function prazoSla(limite: string | null | undefined): Prazo {
  if (!limite) return { texto: tr('sem prazo', 'no due date'), nivel: 'neutro' }
  const d = diasEntre(HOJE, limite)
  if (d < 0) return { texto: tr(`atrasado ${-d} ${d === -1 ? 'dia' : 'dias'}`, `${-d} ${d === -1 ? 'day' : 'days'} overdue`), nivel: 'critico' }
  if (d === 0) return { texto: tr('vence hoje', 'due today'), nivel: 'critico' }
  if (d <= 2) return { texto: tr(`vence em ${d} ${d === 1 ? 'dia' : 'dias'}`, `due in ${d} ${d === 1 ? 'day' : 'days'}`), nivel: 'atencao' }
  return { texto: tr(`vence em ${d} dias`, `due in ${d} days`), nivel: 'neutro' }
}

/** Dias úteis (seg a sex) depois de `de` até `ate`, mesma regra de app.dias_uteis_entre. */
export function diasUteisEntre(de: string, ate: string): number {
  let n = 0
  for (let t = utc(de) + DIA_MS; t <= utc(ate); t += DIA_MS) {
    const dia = new Date(t).getUTCDay()
    if (dia !== 0 && dia !== 6) n += 1
  }
  return n
}

/** Primeiro dia do mês deslocado `meses` a partir do mês de `iso` (0 = o próprio mês; −1 = o anterior). */
export function inicioDoMes(iso: string, meses = 0): string {
  const [a, m] = iso.slice(0, 7).split('-').map(Number)
  const total = a * 12 + (m - 1) + meses
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}

/** Último dia do mês de `iso`. */
export function fimDoMes(iso: string): string {
  return somarDias(inicioDoMes(iso, 1), -1)
}
