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
  R1: 'Dinheiro travado por evidência', R2: 'Em risco de cair', R3: 'Verba vencendo', R4: 'Perto de subir com verba livre',
  R5: 'Perto de subir sem verba', R6: 'Campanha abaixo da projeção', R7: 'Máquina abaixo da faixa', R8: 'Indicador extra mais perto',
  R9: 'Trava de adimplência', R10: 'Programa de fidelidade',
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
  { campo: 'crescimento', nome: 'Crescimento', meta: 0.08, pp: 0.01, formato: (v) => pct(v, 1, true) },
  { campo: 'pontualidade', nome: 'Pontualidade (base do financeiro)', meta: 1, pp: 0.005, formato: (v) => pct(v, 1) },
  { campo: 'sellout', nome: 'Sell-out e tintométrico', meta: 1, pp: 0.005, formato: (v) => pct(v, 0) },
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
        texto: `Cobre ${itensPend.join(' e ').toLowerCase()} da ${a.codigo} (${a.tipo_nome}): a nota de crédito de ${brl(a.valor)} só sai com a evidência (fim em ${data(a.fim)}).`,
        porque: `ação ${a.codigo} aguardando evidência do cliente; valor em jogo = valor da ação, ${brl(a.valor)}.` })
    })

    // R2: em risco de cair (desconto perdido no trimestre)
    if (p.status_carteira === 'em_risco') {
      const abaixo = segmentos.find((s) => atual && s.ordem === atual.ordem - 1)
      const perda = abaixo && atual ? (Number(atual.desconto_base) - Number(abaixo.desconto_base)) * rec : 0
      const dist = (Number(p.piso_atual) - Number(p.mm3)) / Number(p.piso_atual)
      itens.push({ ...base, regra: 'R2', nome: NOME_REGRA.R2, valor: perda, link: `/politica/clientes?painel=${p.codigo}`,
        texto: `Média dos últimos 3 meses ${pct(dist, 1)} abaixo do piso de ${nomeSegmento(p.segmento)}: precisa de ${litros(p.faltam_risco)} em ${mes} para sair do risco.`,
        porque: `status "em risco"; valor em jogo = desconto de base perdido (${pct(perda / (rec || 1), 1)}) × receita do trimestre ${brl(rec)} = ${brl(perda)}.` })
    }

    const verbas = carteira.filter((v) => v.cliente_id === p.id).sort((a, b) => a.validade.localeCompare(b.validade))
    // R3: verba com saldo vencendo
    verbas.filter((v) => Number(v.dias_para_vencer) <= DIAS_VERBA).forEach((v) => {
      itens.push({ ...base, regra: 'R3', nome: NOME_REGRA.R3, valor: Number(v.disponivel), link: `/verbas/acoes/nova?verba=${v.codigo}`,
        texto: `${brl(v.disponivel)} de ${v.tipo_nome} vencem em ${data(v.validade)}: crie a ação antes.`,
        porque: `verba ${v.codigo} com saldo e ${v.dias_para_vencer} dias para vencer (limite ${DIAS_VERBA}); valor em jogo = saldo.` })
    })

    // R4 e R5: perto de subir, com ou sem verba livre
    if (p.status_carteira === 'perto_de_subir' && prox) {
      const nomeProx = nomeSegmento(p.proximo_segmento)
      const v = verbas[0]
      if (v) {
        itens.push({ ...base, regra: 'R4', nome: NOME_REGRA.R4, valor: ganhoSubida, link: `/verbas/acoes/nova?cliente=${p.codigo}`,
          texto: `Use ${brl(v.disponivel)} de ${v.tipo_nome} numa ação que puxe volume: faltam ${litros(p.faltam_subir)} de compra em ${mes} para ${nomeProx}.`,
          porque: `perto de subir com verba livre; valor em jogo = ganho de desconto de base (${pct(Number(prox.desconto_base) - Number(atual?.desconto_base ?? 0), 1)}) × receita do trimestre ${brl(rec)} = ${brl(ganhoSubida)}.` })
      } else {
        itens.push({ ...base, regra: 'R5', nome: NOME_REGRA.R5, valor: ganhoSubida, link: `/clientes/${p.codigo}/politica`,
          texto: `Combine uma antecipação de compra: faltam ${litros(p.faltam_subir)} de compra em ${mes} para ${nomeProx} (prazo ${atual?.prazo_dias ?? ''} → ${prox.prazo_dias} dias).`,
          porque: `perto de subir sem verba livre; valor em jogo = ganho de desconto de base × receita do trimestre = ${brl(ganhoSubida)}.` })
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
        texto: `Faltam ${litros(faltam)} premium para a meta da ${camp.campanha} (projeção ${litros(camp.projecao_litros)}); bônus estimado ${brl(bonus)}.`,
        porque: `projeção ${litros(camp.projecao_litros)} abaixo da meta ${litros(camp.meta_litros)}; bônus estimado = taxa ${pct(camp.taxa_efetiva, 1)} × meta × preço médio por litro.` })
    }

    // R7: máquina parada ou abaixo de 80% depois do dia 15
    const diaHoje = diasEntre(inicioDoMes(HOJE), HOJE) + 1
    maquinas.filter((m) => m.cliente_id === p.id).forEach((m) => {
      const abaixo = diaHoje > DIA_CORTE_MAQUINA && m.atingimento_projetado !== null && Number(m.atingimento_projetado) < FAIXA_MAQUINA
      if (!m.parada && !abaixo) return
      const parada = m.dias_sem_tingir === null || m.dias_sem_tingir === undefined
        ? 'parada, sem leitura de tingimento'
        : `parada há ${plural(Number(m.dias_sem_tingir), 'dia útil', 'dias úteis')}`
      const status = m.parada ? parada : `em ${pct(m.atingimento_projetado)} da meta no ritmo`
      itens.push({ ...base, regra: 'R7', nome: NOME_REGRA.R7, valor: Number(m.valor_parcela_base), link: `/maquinas/${m.id}`,
        texto: `Máquina ${m.codigo} ${status}: abaixo de 80% da meta o ressarcimento é zero.`,
        porque: `valor em jogo = parcela de referência do mês, ${brl(m.valor_parcela_base)}.` })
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
          texto: `${x.nome}: ${x.formato(x.valor)} contra ${x.formato(x.meta)}; batendo, o desconto vai de ${pct(atualTotal, 1)} a ${pct(atualTotal + x.pp, 1)}.`,
          porque: `indicador não batido mais perto da meta no 4º tri (parcial); valor em jogo = ${pct(x.pp, 1)} × receita do trimestre ${brl(rec)} = ${brl(x.pp * rec)}.` })
      }
    }

    // R9: título vencido há mais de 30 dias na base do financeiro trava a subida
    if (Number(p.dias_maior_atraso) > DIAS_TITULO) {
      itens.push({ ...base, regra: 'R9', nome: NOME_REGRA.R9, valor: ganhoSubida, link: `/clientes/${p.codigo}/politica`,
        texto: `Título vencido há ${p.dias_maior_atraso} dias na base do financeiro trava a subida: resolva com o financeiro do cliente.`,
        porque: `maior atraso ${p.dias_maior_atraso} dias na base externa do financeiro (limite ${DIAS_TITULO}); valor em jogo = ganho de desconto bloqueado, ${brl(ganhoSubida)}.` })
    }

    // R10 (programa de fidelidade) fica fora da versão de portfólio
  }
  return itens.sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1))
}

export const FECHAMENTO_SEGMENTO = somarDias(fimDoMes(HOJE), 1)
