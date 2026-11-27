/**
 * Formatação dos números do AIM (moeda, percentuais, litros e datas) no idioma ativo.
 * Português: R$ 48,2 mi · 12.101 L · 08/11/2026. Inglês: R$ 48.2M · 12,101 L · Nov 8, 2026.
 * A moeda é sempre o real: a empresa da demonstração é brasileira.
 */
import { EN, LOCALE } from './idioma'

const inteiro = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const umaCasa = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const duasCasas = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const MENOS = '−' // sinal de menos tipográfico

/** Escalas da moeda compacta: "mi" e "mil" em português, "M" e "K" em inglês. */
const MILHAO = EN ? 'M' : ' mi'
const MIL = EN ? 'K' : ' mil'

function sinal(v: number, comMais: boolean): string {
  if (v < 0) return MENOS
  return comMais && v > 0 ? '+' : ''
}

/** Texto para valor ausente (null, undefined ou não numérico): nunca vira "R$ 0" por engano. */
export const SEM_VALOR = EN ? 'n/a' : 'n/d'

/** Valor ausente: null, undefined ou que não vira número finito (NaN, texto inválido). */
export function ausente(v: number | string | null | undefined): v is null | undefined {
  if (v === null || v === undefined) return true
  return !Number.isFinite(typeof v === 'number' ? v : Number(v))
}

/** Converte para número; ausente vira 0 (para contas). Para exibir, use os formatadores, que mostram "n/d". */
export function num(v: number | null | undefined): number {
  if (v === null || v === undefined) return 0
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Formata um número com o locale ativo e as casas dadas. */
export function numero(v: number, casas = 0): string {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v)
}

/**
 * Moeda compacta (ausente: "n/d"). Português: R$ 48,2 mi · R$ 180 mil · R$ 352,8 mil · R$ 1.125.
 * Inglês: R$ 48.2M · R$ 180K · R$ 352.8K · R$ 1,125. Abaixo de 10 mil, valor cheio.
 */
export function brl(valor: number | string | null | undefined, opcoes: { sinal?: boolean } = {}): string {
  if (ausente(valor)) return SEM_VALOR
  const v = num(valor as number)
  const a = Math.abs(v)
  const s = Math.round(a) === 0 ? '' : sinal(v, opcoes.sinal ?? false)
  if (a >= 999_950) return `${s}R$ ${umaCasa.format(a / 1_000_000)}${MILHAO}`
  if (a >= 10_000) {
    const mil = Math.round(a / 100) / 10
    return `${s}R$ ${Number.isInteger(mil) ? inteiro.format(mil) : umaCasa.format(mil)}${MIL}`
  }
  return `${s}R$ ${inteiro.format(Math.round(a))}`
}

/** Moeda por extenso, sem centavos: R$ 1.125 · R$ 91.809 (inglês: R$ 1,125). */
export function brlCheio(valor: number | string | null | undefined): string {
  if (ausente(valor)) return SEM_VALOR
  const v = num(valor as number)
  return `${v < 0 ? MENOS : ''}R$ ${inteiro.format(Math.abs(Math.round(v)))}`
}

/** Moeda com centavos: R$ 16,83 (inglês: R$ 16.83). */
export function brlCentavos(valor: number | string | null | undefined): string {
  if (ausente(valor)) return SEM_VALOR
  const v = num(valor as number)
  return `${v < 0 ? MENOS : ''}R$ ${duasCasas.format(Math.abs(v))}`
}

/** Valor em milhões com 1 casa, sem "R$" (eixos e tabelas da cascata). */
export function milhoes(valor: number | string | null | undefined): string {
  if (ausente(valor)) return SEM_VALOR
  return umaCasa.format(num(valor as number) / 1_000_000)
}

/** Percentual a partir de fração: 0.38 → "38%"; com sinal → "+38%". */
export function pct(frac: number | string | null | undefined, casas = 0, comSinal = false): string {
  if (ausente(frac)) return SEM_VALOR
  const v = num(frac as number) * 100
  if (Number(Math.abs(v).toFixed(casas)) === 0) return `${numero(0, casas)}%`
  return `${sinal(v, comSinal)}${numero(Math.abs(v), casas)}%`
}

/** Litros: 12.101 L (inglês: 12,101 L). */
export function litros(v: number | string | null | undefined): string {
  if (ausente(v)) return SEM_VALOR
  return `${inteiro.format(Math.round(num(v as number)))} L`
}

/** Inteiro no locale ativo: 12.101 (inglês: 12,101). */
export function inteiroBR(v: number | string | null | undefined): string {
  return inteiro.format(Math.round(num(v as number)))
}

const MESES_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MESES = EN ? MESES_EN : MESES_PT

/** Data ISO (aaaa-mm-dd), sem fuso: 08/11/2026 (inglês: Nov 8, 2026). */
export function data(iso: string | null | undefined): string {
  if (!iso) return SEM_VALOR
  const [a, m, d] = iso.slice(0, 10).split('-')
  return EN ? `${MESES_EN[Number(m) - 1]} ${Number(d)}, ${a}` : `${d}/${m}/${a}`
}

/** Dia e mês: 08/11 (inglês: Nov 8). */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return SEM_VALOR
  const [, m, d] = iso.slice(0, 10).split('-')
  return EN ? `${MESES_EN[Number(m) - 1]} ${Number(d)}` : `${d}/${m}`
}

/** Mês e ano curtos: nov/26 (inglês: Nov '26). */
export function mesAno(iso: string): string {
  const [a, m] = iso.split('-')
  return EN ? `${MESES_EN[Number(m) - 1]} '${a.slice(2)}` : `${MESES_PT[Number(m) - 1]}/${a.slice(2)}`
}

export function plural(n: number, um: string, varios: string): string {
  return `${inteiroBR(n)} ${n === 1 ? um : varios}`
}

const MESES_EXTENSO_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MESES_EXTENSO_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Nome do mês por extenso: 2026-11-08 → "novembro" (inglês: "November"). */
export function mesExtenso(iso: string): string {
  return (EN ? MESES_EXTENSO_EN : MESES_EXTENSO_PT)[Number(iso.slice(5, 7)) - 1]
}

/** Abreviação do mês sem o ano: 2026-08-01 → "ago" (inglês: "Aug"). */
export function mesCurto(iso: string): string {
  return MESES[Number(iso.slice(5, 7)) - 1]
}
