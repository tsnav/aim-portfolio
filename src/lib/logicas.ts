/** Nomes por extenso das cinco lógicas de medição (a sigla L1 a L5 fica só nos dados). */
import { tr } from './idioma'
import { brlCentavos } from './formato'

export const NOME_LOGICA: Record<string, string> = {
  L1: tr('retorno da ação (ROI)', 'action return (ROI)'),
  L2: tr('custo por litro novo', 'cost per incremental liter'),
  L3: tr('custo de atender o cliente', 'cost to serve the customer'),
  L4: tr('conformidade e recuperação de valores', 'compliance and value recovery'),
  L5: tr('valor dos dados comprados', 'value of purchased data'),
}

export function nomeLogica(codigo: string | null | undefined): string {
  return (codigo && NOME_LOGICA[codigo]) ?? tr('outra medição', 'other measurement')
}

/**
 * Métrica prevista gravada no banco em forma curta ("custo/L incremental R$ 2,30", "payback 9 meses")
 * reescrita com a unidade por extenso para a tela.
 */
export function metricaLegivel(texto: string | null | undefined): string {
  if (!texto) return tr('sem previsão', 'no forecast')
  const custo = /^custo\/L incremental (R\$ [\d.,]+)$/.exec(texto)
  if (custo) {
    // o número gravado vem no formato brasileiro (R$ 2,30): em inglês, refaz com o formatador
    const valor = Number(custo[1].replace('R$ ', '').replace(/\./g, '').replace(',', '.'))
    return tr(`${custo[1]} por litro novo`, `${brlCentavos(valor)} per incremental liter`)
  }
  const payback = /^payback (\d+) (mês|meses)$/.exec(texto)
  if (payback) {
    const meses = Number(payback[1])
    return tr(`se paga em ${payback[1]} ${payback[2]}`, `pays back in ${payback[1]} ${meses === 1 ? 'month' : 'months'}`)
  }
  return texto
}
