/**
 * Próxima melhor ação (ficha C4): 10 regras avaliadas sobre as mesmas views das telas, cada uma com o valor em jogo.
 * Um cliente (clienteId) ou a carteira inteira do usuário (null, a RLS recorta). Ordem: maior valor em jogo primeiro.
 * Limiares [proposta] da ficha: verba vencendo em 30 dias, máquina abaixo de 80% depois do dia 15 ou parada,
 * título vencido há mais de 30 dias, mix abaixo de 35% para o convite ao programa.
 * P1: Pedido eficiente saiu (4 indicadores, extras de 3,0%); a trava de adimplência e a Pontualidade vêm da base externa
 * do financeiro; a evidência libera a nota de crédito (não há mais "pagamento"); nenhuma regra usa sinal de geotag.
 */
import { supabase, exigir } from '@/lib/supabase'
import { HOJE, CAMPANHA_ATIVA, diasEntre, inicioDoMes, somarDias, fimDoMes } from '@/lib/datas'
import { brl, data, litros, mesExtenso, pct, plural } from '@/lib/formato'
import { CLUBE_DEMAO_ATIVO } from '@/lib/modulos'
import { nomeSegmento } from '@/componentes/base'
import { rpc, type AcaoLinha, type CampanhaClienteLinha, type CarteiraLinha } from '@/dados/consulta'
import type { IndicadorCliente, PoliticaCliente } from '@/dados/politica'
import { itemParceiro } from '@/dados/portal'
import { tr } from '@/lib/idioma'


export type Regra = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8' | 'R9' | 'R10'

export interface ItemAcao {
  regra: Regra
  nome: string
  clienteId: number
  cliente: string
  clienteCodigo: string
  texto: string
  /** Valor em jogo em R$ (null quando a regra não tem valor calculado). */
  valor: number | null
  link: string
  /** Regra e conta que fizeram o item aparecer ("Por que esta sugestão?"). */
  porque: string
}

export const NOME_REGRA: Record<Regra, string> = {
  R1: tr('Dinheiro travado por evidência', 'Money held pending evidence'), R2: tr('Em risco de cair', 'At risk of moving down'),
  R3: tr('Verba vencendo', 'Allowance expiring'), R4: tr('Perto de subir com verba livre', 'Close to moving up, allowance available'),
  R5: tr('Perto de subir sem verba', 'Close to moving up, no allowance'), R6: tr('Campanha abaixo da projeção', 'Campaign below projection'),
  R7: tr('Máquina abaixo da faixa', 'Machine below range'), R8: tr('Indicador extra mais perto', 'Closest extra indicator'),
  R9: tr('Trava de adimplência', 'Payment-standing lock'), R10: tr('Programa de fidelidade', 'Loyalty program'),
}

/** Regras em uso: a R10 (Clube Demão) só conta com o programa visível. */
export const QTD_REGRAS = CLUBE_DEMAO_ATIVO ? 10 : 9

const DIAS_VERBA = 30
const DIA_CORTE_MAQUINA = 15
const FAIXA_MAQUINA = 0.8
const DIAS_TITULO = 30
const TRIMESTRE_ATUAL = '2026T4'

/** Meta numérica e pontos de desconto de cada indicador (régua da política, F5). */
const INDICADORES: { campo: 'mix' | 'crescimento' | 'pontualidade' | 'sellout'; nome: string; meta: number; pp: number; formato: (v: number) => string }[] = [
  { campo: 'mix', nome: 'Mix', meta: 0.35, pp: 0.01, formato: (v) => pct(v, 1) },
  { campo: 'crescimento', nome: tr('Crescimento', 'Growth'), meta: 0.08, pp: 0.01, formato: (v) => pct(v, 1, true) },
  { campo: 'pontualidade', nome: tr('Pontualidade (base do financeiro)', 'Punctuality (finance file)'), meta: 1, pp: 0.005, formato: (v) => pct(v, 1) },
  { campo: 'sellout', nome: tr('Sell-out e tintométrico', 'Sell-out & tinting'), meta: 1, pp: 0.005, formato: (v) => pct(v, 0) },
]

interface Segmento { codigo: string; ordem: number; desconto_base: number; prazo_dias: number }
interface Maquina { id: number; cliente_id: number; codigo: string; parada: boolean; dias_sem_tingir: number | null; atingimento_projetado: number | null; valor_parcela_base: number }
interface Evid { acao_id: number; item: string }

function porCliente<Q extends { eq: (c: string, v: number) => Q }>(q: Q, coluna: string, id: number | null): Q {
  return id === null ? q : q.eq(coluna, id)
}

/** Lê com tolerância: uma regra cujo dado não está visível ao perfil simplesmente não dispara. */
async function talvez<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const r = await p
  return r.error ? [] : ((r.data ?? []) as T[])
}

export async function itensProximaAcao(clienteId: number | null): Promise<ItemAcao[]> {
  const [politica, segmentos, acoes, carteira, campanhas, maquinas, indicadores] = await Promise.all([
    exigir<PoliticaCliente[]>(await porCliente(supabase.from('v_f5_politica_cliente').select('*'), 'id', clienteId)),
    talvez<Segmento>(supabase.from('segmento').select('codigo, ordem, desconto_base, prazo_dias')),
    talvez<AcaoLinha>(porCliente(supabase.from('v_f4_acao').select('*').eq('status', 'aguardando_evidencia'), 'cliente_id', clienteId)),
    talvez<CarteiraLinha>(porCliente(supabase.from('v_f4_carteira').select('*').gte('validade', HOJE).gt('disponivel', 0), 'cliente_id', clienteId)),
    talvez<CampanhaClienteLinha>(porCliente(supabase.from('v_f4_campanha_cliente').select('*').eq('campanha_codigo', CAMPANHA_ATIVA), 'cliente_id', clienteId)),
    talvez<Maquina>(porCliente(supabase.from('v_f5_maquina').select('id, cliente_id, codigo, parada, dias_sem_tingir, atingimento_projetado, valor_parcela_base'), 'cliente_id', clienteId)),
    rpc<IndicadorCliente>('fn_f5_indicadores', { p_trimestre: TRIMESTRE_ATUAL }).catch(() => [] as IndicadorCliente[]),
  ])
  const evid = acoes.length === 0 ? [] : await talvez<Evid>(supabase.from('evidencia').select('acao_id, item')
    .in('acao_id', acoes.map((a) => a.id)).eq('enviado_por', 'C').in('status', ['pendente', 'ajuste']))

  const seg = (c: string | null) => segmentos.find((s) => s.codigo === c)
  const receita = (id: number) => Number(indicadores.find((i) => i.cliente_id === id)?.receita_base ?? 0)
  const itens: ItemAcao[] = []
  const mes = mesExtenso(HOJE)

  for (const p of politica) {
    const base = { clienteId: p.id, cliente: p.nome_fantasia, clienteCodigo: p.codigo }
    const rec = receita(p.id)
    const atual = seg(p.segmento)
    const prox = seg(p.proximo_segmento)
    const ganhoSubida = prox && atual ? (Number(prox.desconto_base) - Number(atual.desconto_base)) * rec : 0

    // R1: ação parada esperando evidência do cliente
    acoes.filter((a) => a.cliente_id === p.id).forEach((a) => {
      const itensPend = evid.filter((e) => e.acao_id === a.id).map((e) => itemParceiro(e.item))
      if (itensPend.length === 0) return
      itens.push({ ...base, regra: 'R1', nome: NOME_REGRA.R1, valor: Number(a.valor), link: `/verbas/acoes/${a.codigo}`,
        texto: tr(`Cobre ${itensPend.join(' e ').toLowerCase()} da ${a.codigo} (${a.tipo_nome}): a nota de crédito de ${brl(a.valor)} só sai com a evidência (fim em ${data(a.fim)}).`,
          `Follow up on ${itensPend.join(' and ').toLowerCase()} for ${a.codigo} (${a.tipo_nome}): the ${brl(a.valor)} credit note is only issued with proof of execution (ends ${data(a.fim)}).`),
        porque: tr(`ação ${a.codigo} aguardando evidência do cliente; valor em jogo = valor da ação, ${brl(a.valor)}.`,
          `action ${a.codigo} waiting for proof of execution from the customer; value at stake = action value, ${brl(a.valor)}.`) })
    })

    // R2: em risco de cair (desconto perdido no trimestre)
    if (p.status_carteira === 'em_risco') {
      const abaixo = segmentos.find((s) => atual && s.ordem === atual.ordem - 1)
      const perda = abaixo && atual ? (Number(atual.desconto_base) - Number(abaixo.desconto_base)) * rec : 0
      const dist = (Number(p.piso_atual) - Number(p.mm3)) / Number(p.piso_atual)
      itens.push({ ...base, regra: 'R2', nome: NOME_REGRA.R2, valor: perda, link: `/politica/clientes?painel=${p.codigo}`,
        texto: tr(`Média dos últimos 3 meses ${pct(dist, 1)} abaixo do piso de ${nomeSegmento(p.segmento)}: precisa de ${litros(p.faltam_risco)} em ${mes} para sair do risco.`,
          `3-month average ${pct(dist, 1)} below the ${nomeSegmento(p.segmento)} tier floor: needs ${litros(p.faltam_risco)} in ${mes} to get out of risk.`),
        porque: tr(`status "em risco"; valor em jogo = desconto de base perdido (${pct(perda / (rec || 1), 1)}) × receita do trimestre ${brl(rec)} = ${brl(perda)}.`,
          `status "at risk"; value at stake = base discount lost (${pct(perda / (rec || 1), 1)}) × quarter revenue ${brl(rec)} = ${brl(perda)}.`) })
    }

    const verbas = carteira.filter((v) => v.cliente_id === p.id).sort((a, b) => a.validade.localeCompare(b.validade))
    // R3: verba com saldo vencendo
    verbas.filter((v) => Number(v.dias_para_vencer) <= DIAS_VERBA).forEach((v) => {
      itens.push({ ...base, regra: 'R3', nome: NOME_REGRA.R3, valor: Number(v.disponivel), link: `/verbas/acoes/nova?verba=${v.codigo}`,
        texto: tr(`${brl(v.disponivel)} de ${v.tipo_nome} vencem em ${data(v.validade)}: crie a ação antes.`,
          `${brl(v.disponivel)} of ${v.tipo_nome} expires on ${data(v.validade)}: create the action before then.`),
        porque: tr(`verba ${v.codigo} com saldo e ${v.dias_para_vencer} dias para vencer (limite ${DIAS_VERBA}); valor em jogo = saldo.`,
          `allowance ${v.codigo} has a balance and ${v.dias_para_vencer} days to expire (limit ${DIAS_VERBA}); value at stake = balance.`) })
    })

    // R4 e R5: perto de subir, com ou sem verba livre
    if (p.status_carteira === 'perto_de_subir' && prox) {
      const nomeProx = nomeSegmento(p.proximo_segmento)
      const v = verbas[0]
      if (v) {
        itens.push({ ...base, regra: 'R4', nome: NOME_REGRA.R4, valor: ganhoSubida, link: `/verbas/acoes/nova?cliente=${p.codigo}`,
          texto: tr(`Use ${brl(v.disponivel)} de ${v.tipo_nome} numa ação que puxe volume: faltam ${litros(p.faltam_subir)} de compra em ${mes} para ${nomeProx}.`,
            `Use ${brl(v.disponivel)} of ${v.tipo_nome} in an action that drives volume: ${litros(p.faltam_subir)} of purchases to go in ${mes} to reach ${nomeProx}.`),
          porque: tr(`perto de subir com verba livre; valor em jogo = ganho de desconto de base (${pct(Number(prox.desconto_base) - Number(atual?.desconto_base ?? 0), 1)}) × receita do trimestre ${brl(rec)} = ${brl(ganhoSubida)}.`,
            `close to moving up with an allowance available; value at stake = base discount gain (${pct(Number(prox.desconto_base) - Number(atual?.desconto_base ?? 0), 1)}) × quarter revenue ${brl(rec)} = ${brl(ganhoSubida)}.`) })
      } else {
        itens.push({ ...base, regra: 'R5', nome: NOME_REGRA.R5, valor: ganhoSubida, link: `/clientes/${p.codigo}/politica`,
          texto: tr(`Combine uma antecipação de compra: faltam ${litros(p.faltam_subir)} de compra em ${mes} para ${nomeProx} (prazo ${atual?.prazo_dias ?? ''} → ${prox.prazo_dias} dias).`,
            `Agree on a pull-forward purchase: ${litros(p.faltam_subir)} of purchases to go in ${mes} to reach ${nomeProx} (terms ${atual?.prazo_dias ?? ''} → ${prox.prazo_dias} days).`),
          porque: tr(`perto de subir sem verba livre; valor em jogo = ganho de desconto de base × receita do trimestre = ${brl(ganhoSubida)}.`,
            `close to moving up with no allowance available; value at stake = base discount gain × quarter revenue = ${brl(ganhoSubida)}.`) })
      }
    }

    // R6: campanha ativa com projeção abaixo da meta
    const camp = campanhas.find((c) => c.cliente_id === p.id)
    if (camp && Number(camp.projecao_litros) < Number(camp.meta_litros)) {
      const faltam = Number(camp.meta_litros) - Number(camp.realizado_litros)
      // [proposta] bônus estimado = taxa × meta × preço médio por litro do cliente (receita do trimestre ÷ 3 × MM3)
      const precoMedio = Number(p.mm3) > 0 ? rec / (3 * Number(p.mm3)) : 0
      const bonus = Number(camp.taxa_efetiva) * Number(camp.meta_litros) * precoMedio
      itens.push({ ...base, regra: 'R6', nome: NOME_REGRA.R6, valor: bonus, link: `/verbas/campanhas/${CAMPANHA_ATIVA}`,
        texto: tr(`Faltam ${litros(faltam)} premium para a meta da ${camp.campanha} (projeção ${litros(camp.projecao_litros)}); bônus estimado ${brl(bonus)}.`,
          `${litros(faltam)} of premium to go to hit the ${camp.campanha} target (projection ${litros(camp.projecao_litros)}); estimated bonus ${brl(bonus)}.`),
        porque: tr(`projeção ${litros(camp.projecao_litros)} abaixo da meta ${litros(camp.meta_litros)}; bônus estimado = taxa ${pct(camp.taxa_efetiva, 1)} × meta × preço médio por litro.`,
          `projection ${litros(camp.projecao_litros)} below the ${litros(camp.meta_litros)} target; estimated bonus = rate ${pct(camp.taxa_efetiva, 1)} × target × average price per liter.`) })
    }

    // R7: máquina parada ou abaixo de 80% depois do dia 15
    const diaHoje = diasEntre(inicioDoMes(HOJE), HOJE) + 1
    maquinas.filter((m) => m.cliente_id === p.id).forEach((m) => {
      const abaixo = diaHoje > DIA_CORTE_MAQUINA && m.atingimento_projetado !== null && Number(m.atingimento_projetado) < FAIXA_MAQUINA
      if (!m.parada && !abaixo) return
      const parada = m.dias_sem_tingir === null || m.dias_sem_tingir === undefined
        ? tr('parada, sem leitura de tingimento', 'idle, no tinting reading')
        : tr(`parada há ${plural(Number(m.dias_sem_tingir), 'dia útil', 'dias úteis')}`, `idle for ${plural(Number(m.dias_sem_tingir), 'business day', 'business days')}`)
      const status = m.parada ? parada : tr(`em ${pct(m.atingimento_projetado)} da meta no ritmo`, `at ${pct(m.atingimento_projetado)} of target at the current pace`)
      itens.push({ ...base, regra: 'R7', nome: NOME_REGRA.R7, valor: Number(m.valor_parcela_base), link: `/maquinas/${m.id}`,
        texto: tr(`Máquina ${m.codigo} ${status}: abaixo de 80% da meta o ressarcimento é zero.`,
          `Machine ${m.codigo} ${status}: below 80% of target, the reimbursement is zero.`),
        porque: tr(`valor em jogo = parcela de referência do mês, ${brl(m.valor_parcela_base)}.`,
          `value at stake = reference installment for the month, ${brl(m.valor_parcela_base)}.`) })
    })

    // R8: indicador extra não batido mais perto da meta
    const ind = indicadores.find((i) => i.cliente_id === p.id)
    if (ind) {
      const naoBatidos = INDICADORES.filter((x) => !ind[`${x.campo}_ok`] && ind[x.campo] !== null)
        .map((x) => ({ ...x, valor: Number(ind[x.campo]), distancia: (x.meta - Number(ind[x.campo])) / x.meta }))
        .sort((a, b) => a.distancia - b.distancia)
      const x = naoBatidos[0]
      if (x) {
        const atualTotal = Number(p.desconto_total ?? 0)
        itens.push({ ...base, regra: 'R8', nome: NOME_REGRA.R8, valor: x.pp * rec, link: `/clientes/${p.codigo}/politica`,
          texto: tr(`${x.nome}: ${x.formato(x.valor)} contra ${x.formato(x.meta)}; batendo, o desconto vai de ${pct(atualTotal, 1)} a ${pct(atualTotal + x.pp, 1)}.`,
            `${x.nome}: ${x.formato(x.valor)} against ${x.formato(x.meta)}; if met, the discount goes from ${pct(atualTotal, 1)} to ${pct(atualTotal + x.pp, 1)}.`),
          porque: tr(`indicador não batido mais perto da meta no 4º tri (parcial); valor em jogo = ${pct(x.pp, 1)} × receita do trimestre ${brl(rec)} = ${brl(x.pp * rec)}.`,
            `unmet indicator closest to target in Q4 (partial); value at stake = ${pct(x.pp, 1)} × quarter revenue ${brl(rec)} = ${brl(x.pp * rec)}.`) })
      }
    }

    // R9: título vencido há mais de 30 dias na base do financeiro trava a subida
    if (Number(p.dias_maior_atraso) > DIAS_TITULO) {
      itens.push({ ...base, regra: 'R9', nome: NOME_REGRA.R9, valor: ganhoSubida, link: `/clientes/${p.codigo}/politica`,
        texto: tr(`Título vencido há ${p.dias_maior_atraso} dias na base do financeiro trava a subida: resolva com o financeiro do cliente.`,
          `An invoice ${p.dias_maior_atraso} days past due in the finance file blocks the move-up: resolve it with the customer's finance team.`),
        porque: tr(`maior atraso ${p.dias_maior_atraso} dias na base externa do financeiro (limite ${DIAS_TITULO}); valor em jogo = ganho de desconto bloqueado, ${brl(ganhoSubida)}.`,
          `longest delay ${p.dias_maior_atraso} days in the external finance file (limit ${DIAS_TITULO}); value at stake = blocked discount gain, ${brl(ganhoSubida)}.`) })
    }

    // R10 (programa de fidelidade) fica fora da versão de portfólio
  }
  return itens.sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1))
}

export const FECHAMENTO_SEGMENTO = somarDias(fimDoMes(HOJE), 1)
