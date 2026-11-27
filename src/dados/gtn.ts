/**
 * Leitura da sessão Gross-to-Net e Provisões (F5). Tudo vem das views v_f5_gtn_* e das funções fn_f5_gtn_*
 * (migração 20261108130100_f5_gtn.sql, ajustadas na P1: a saída é sempre a nota de crédito, sem "pago" nem caixa);
 * a RLS recorta o Gerente pela região. Telas só de leitura (decisão D7).
 */
import { supabase, exigir } from '@/lib/supabase'
import { PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'
import { rpc, todasAsLinhas, useConsulta } from './consulta'
import { tr } from '@/lib/idioma'

export type Grupo = 'acordos' | 'promocao' | 'compensacoes'

export interface TipoGtn {
  grupo: Grupo; tipo_verba: string; tipo_nome: string; itens: number; concedido: number; baixado: number
  clawback: number; liquido: number; provisionado: number; revertido: number; nc_ate_corte: number
  nc_depois: number; em_aberto: number; extraido: number; diferenca: number
}

export interface ClienteGtn {
  cliente_id: number; codigo: string; cliente: string; regiao: string; segmento: string | null
  receita_bruta: number; politica: number; cs: number; ga: number; ops: number; receita_liquida: number; valor_tipo: number
}

export interface MesGtn { mes: string; competencia: number; nc_emitida: number; nc_do_periodo: number; nc_anterior: number }

export interface CampanhaGtn {
  campanha_id: number; codigo: string; nome: string; inicio: string; fim: string; status: string
  provisao_mensal: number; acerto: number; clientes_provisionados: number; provisao_ultimo_mes: number
  apurado: number; atingiram: number; faturamento_atingiu: number; participantes: number
}

export interface PassivoGtn {
  origem: 'verba' | 'claim'; item_id: number; codigo: string; cliente_id: number; cliente_codigo: string; cliente: string
  regiao_id: number; vendedor: string; tipo_verba: string; tipo_nome: string; grupo: Grupo; competencia: string
  validade: string | null; idade_dias: number; faixa_idade: FaixaIdade; dias_para_vencer: number | null
  faixa_validade: FaixaValidade; disponivel: number; comprometido: number; extraido: number; em_aberto: number
}

export type FaixaIdade = '0-30' | '31-60' | '61-90' | '90+'
export type FaixaValidade = 'ate-30' | '31-60' | '61-90' | '90+' | 'sem-validade'

export interface ClawbackGtn {
  acao_id: number; codigo: string; cliente_id: number; cliente_codigo: string; cliente: string; regiao_id: number
  status: string; adiantado: number; ganho: number; saldo_devolver: number; valor_devolvido: number; nao_devolvido: number
  clawback_aberto_em: string | null; marcado_em: string | null; marcado_por: string | null; competencia: string | null
}

export interface ReversaoGtn {
  id: number; data: string; valor: number; verba_id: number; verba_codigo: string; cliente_id: number
  cliente_codigo: string; cliente: string; regiao_id: number; vendedor: string; tipo_verba: string; tipo_nome: string
  grupo: Grupo; competencia: string; motivo: 'expiracao_sem_uso' | 'recusa_evidencia'
}

export interface OrcamentoGtn { mes: string; grupo: Grupo; valor: number }

export interface MovimentoVerba { id: number; data: string; tipo: string; valor: number; descricao: string }

export const NOME_GRUPO: Record<Grupo, string> = {
  acordos: tr('Acordos Comerciais', 'Commercial Agreements'), promocao: tr('Promoção e Ativação', 'Promotion & Activation'),
  compensacoes: tr('Compensações Operacionais', 'Compensation Claims'),
}
export const GRUPOS: Grupo[] = ['acordos', 'promocao', 'compensacoes']

/** Números vêm do PostgREST como string; convertidos uma vez aqui. */
function numerico<T extends object>(linhas: T[], campos: (keyof T)[]): T[] {
  return linhas.map((l) => {
    const c = { ...l }
    campos.forEach((k) => { (c as Record<keyof T, unknown>)[k] = Number(l[k] ?? 0) })
    return c
  })
}

const PER = { p_inicio: PERIODO_INICIO, p_fim: PERIODO_FIM }

export function useTiposGtn() {
  return useConsulta(['gtn-tipo'], async () => numerico(await rpc<TipoGtn>('fn_f5_gtn_tipo', PER),
    ['concedido', 'baixado', 'clawback', 'liquido', 'provisionado', 'revertido', 'nc_ate_corte', 'nc_depois', 'em_aberto', 'extraido', 'diferenca']))
}

export function useClientesGtn(tipo: string | null) {
  return useConsulta(['gtn-cliente', tipo], async () => numerico(await rpc<ClienteGtn>('fn_f5_gtn_cliente', { ...PER, p_tipo: tipo }),
    ['receita_bruta', 'politica', 'cs', 'ga', 'ops', 'receita_liquida', 'valor_tipo']))
}

export function useMesesGtn() {
  return useConsulta(['gtn-mes'], async () => numerico(await rpc<MesGtn>('fn_f5_gtn_mes', PER),
    ['competencia', 'nc_emitida', 'nc_do_periodo', 'nc_anterior']))
}

export function useCampanhasGtn() {
  return useConsulta(['gtn-campanha'], async () => numerico(
    exigir<CampanhaGtn[]>(await supabase.from('v_f5_gtn_campanha').select('*').order('inicio')),
    ['provisao_mensal', 'acerto', 'provisao_ultimo_mes', 'apurado', 'faturamento_atingiu']))
}

export function usePassivoGtn() {
  return useConsulta(['gtn-passivo'], async () => numerico(
    await todasAsLinhas<PassivoGtn>((de, ate) => supabase.from('v_f5_gtn_passivo').select('*')
      .order('validade', { nullsFirst: false }).order('item_id').range(de, ate)),
    ['disponivel', 'comprometido', 'extraido', 'em_aberto']))
}

export function useClawbackGtn() {
  return useConsulta(['gtn-clawback'], async () => numerico(
    exigir<ClawbackGtn[]>(await supabase.from('v_f5_gtn_clawback').select('*').order('nao_devolvido', { ascending: false })),
    ['adiantado', 'ganho', 'saldo_devolver', 'valor_devolvido', 'nao_devolvido']))
}

export function useReversoesGtn() {
  return useConsulta(['gtn-reversao'], async () => numerico(
    await todasAsLinhas<ReversaoGtn>((de, ate) => supabase.from('v_f5_gtn_reversao').select('*')
      .order('data', { ascending: false }).order('id').range(de, ate)),
    ['valor']))
}

export function useOrcamentoGtn() {
  return useConsulta(['gtn-orcamento'], async () => numerico(
    exigir<OrcamentoGtn[]>(await supabase.from('v_f5_gtn_orcamento').select('*')
      .gte('mes', PERIODO_INICIO).lte('mes', PERIODO_FIM)),
    ['valor']))
}

/** Contrato de Co-Op ou Display por trimestre (v_p1_contrato): saldo de 3% do faturado, validade de 3 meses. */
export interface ContratoGtn {
  campanha_codigo: string; id_operacoes: string | null; cliente_id: number; cliente_codigo: string; cliente: string
  regiao_id: number; trimestre: string; fim: string; saldo: number; validade: string | null; verba_id: number | null
  verba_codigo: string | null; disponivel: number; comprometido: number; nc_emitida: number; revertido: number; status: string
}

/** Contratos com saldo vencido (o saldo não usado no prazo reverte a provisão). */
export function useContratosVencidos() {
  return useConsulta(['gtn-contrato-vencido'], async () => numerico(
    await todasAsLinhas<ContratoGtn>((de, ate) => supabase.from('v_p1_contrato')
      .select('campanha_codigo, id_operacoes, cliente_id, cliente_codigo, cliente, regiao_id, trimestre, fim, saldo, validade, verba_id, verba_codigo, disponivel, comprometido, nc_emitida, revertido, status')
      .eq('status', 'vencido').order('validade', { ascending: false }).order('cliente_id').range(de, ate)),
    ['saldo', 'disponivel', 'comprometido', 'nc_emitida', 'revertido']))
}

export function useExtratoVerba(verbaId: number | null) {
  return useConsulta(['gtn-extrato', verbaId], async () => exigir<MovimentoVerba[]>(
    await supabase.from('movimento_verba').select('id, data, tipo, valor, descricao')
      .eq('verba_id', verbaId ?? 0).lte('data', '2026-11-08').order('data').order('id')), verbaId !== null)
}

/** Soma de um campo numérico. */
export function soma<T>(linhas: readonly T[], campo: (l: T) => number): number {
  return linhas.reduce((s, l) => s + campo(l), 0)
}
