/** Nomes por extenso das cinco lógicas de medição (a sigla L1 a L5 fica só nos dados). */
export const NOME_LOGICA: Record<string, string> = {
  L1: 'retorno da ação (ROI)',
  L2: 'custo por litro novo',
  L3: 'custo de atender o cliente',
  L4: 'conformidade e recuperação de valores',
  L5: 'valor dos dados comprados',
}

export function nomeLogica(codigo: string | null | undefined): string {
  return (codigo && NOME_LOGICA[codigo]) ?? 'outra medição'
}

/**
 * Métrica prevista gravada no banco em forma curta ("custo/L incremental R$ 2,30", "payback 9 meses")
 * reescrita com a unidade por extenso para a tela.
 */
export function metricaLegivel(texto: string | null | undefined): string {
  if (!texto) return 'sem previsão'
  const custo = /^custo\/L incremental (R\$ [\d.,]+)$/.exec(texto)
  if (custo) return `${custo[1]} por litro novo`
  const payback = /^payback (\d+) (mês|meses)$/.exec(texto)
  if (payback) return `se paga em ${payback[1]} ${payback[2]}`
  return texto
}
