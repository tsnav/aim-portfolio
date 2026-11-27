/** Formatação pt-BR dos números do AIM (moeda, percentuais, litros e datas). */

const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const umaCasa = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const duasCasas = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const MENOS = '−' // sinal de menos tipográfico, como no conteúdo da F2

function sinal(v: number, comMais: boolean): string {
  if (v < 0) return MENOS
  return comMais && v > 0 ? '+' : ''
}

/** Texto para valor ausente (null, undefined ou não numérico): nunca vira "R$ 0" por engano. */
export const SEM_VALOR = 'n/d'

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

/** Moeda compacta (ausente: "n/d"): R$ 48,2 mi · R$ 180 mil · R$ 352,8 mil · R$ 13,2 mil · R$ 1.125 (abaixo de 10 mil, valor cheio). */
export function brl(valor: number | string | null | undefined, opcoes: { sinal?: boolean } = {}): string {
  if (ausente(valor)) return SEM_VALOR
  const v = num(valor as number)
  const a = Math.abs(v)
  const s = Math.round(a) === 0 ? '' : sinal(v, opcoes.sinal ?? false)
  if (a >= 999_950) return `${s}R$ ${umaCasa.format(a / 1_000_000)} mi`
  if (a >= 10_000) {
    const mil = Math.round(a / 100) / 10
    return `${s}R$ ${Number.isInteger(mil) ? inteiro.format(mil) : umaCasa.format(mil)} mil`
  }
  return `${s}R$ ${inteiro.format(Math.round(a))}`
}

/** Moeda por extenso, sem centavos: R$ 1.125 · R$ 91.809. */
export function brlCheio(valor: number | string | null | undefined): string {
  if (ausente(valor)) return SEM_VALOR
  const v = num(valor as number)
  return `${v < 0 ? MENOS : ''}R$ ${inteiro.format(Math.abs(Math.round(v)))}`
}

/** Moeda com centavos: R$ 16,83. */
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
  if (Number(Math.abs(v).toFixed(casas)) === 0) return `${(0).toFixed(casas).replace('.', ',')}%`
  const f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
  return `${sinal(v, comSinal)}${f.format(Math.abs(v))}%`
}

/** Litros: 12.101 L. */
export function litros(v: number | string | null | undefined): string {
  if (ausente(v)) return SEM_VALOR
  return `${inteiro.format(Math.round(num(v as number)))} L`
}

export function inteiroBR(v: number | string | null | undefined): string {
  return inteiro.format(Math.round(num(v as number)))
}

/** Data ISO (aaaa-mm-dd) para dd/mm/aaaa, sem fuso. */
export function data(iso: string | null | undefined): string {
  if (!iso) return 'n/d'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return 'n/d'
  const [, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}`
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function mesAno(iso: string): string {
  const [a, m] = iso.split('-')
  return `${MESES[Number(m) - 1]}/${a.slice(2)}`
}

export function plural(n: number, um: string, varios: string): string {
  return `${inteiroBR(n)} ${n === 1 ? um : varios}`
}

const MESES_EXTENSO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Nome do mês por extenso, em minúsculas: 2026-11-08 → "novembro". */
export function mesExtenso(iso: string): string {
  return MESES_EXTENSO[Number(iso.slice(5, 7)) - 1]
}

/** Abreviação do mês sem o ano: 2026-08-01 → "ago". */
export function mesCurto(iso: string): string {
  return MESES[Number(iso.slice(5, 7)) - 1]
}
