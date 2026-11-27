/** Leituras e escritas da sessão Política Comercial (F5): views v_f5_* e funções fn_f5_*. */
import { supabase, exigir } from '@/lib/supabase'
import { rpc, todasAsLinhas, useConsulta, useMutacaoInvalida } from './consulta'

export const TRIMESTRE_ATUAL = '2026T4'
export const TRIMESTRE_FECHADO = '2026T3'

export type StatusCarteira = 'estavel' | 'perto_de_subir' | 'em_risco' | 'travado' | 'aguardando_financeiro'

export interface PoliticaCliente {
  id: number; codigo: string; slug: string; nome_fantasia: string; canal: string; tipo_loja: string; cidade: string; uf: string
  flag_tinting: boolean; regiao_id: number; regiao: string; vendedor_id: number; vendedor: string; mm3: number; segmento: string
  status_segmento: string; proximo_segmento: string | null; piso_proximo: number | null; faltam_mm3: number | null
  perto_de_subir: boolean; piso_atual: number; meses_em_risco: number | null; desconto_base: number | null
  desconto_extras: number | null; desconto_total: number | null; litros_m2: number; litros_m1: number; litros_mes: number
  necessario_subir: number | null; faltam_subir: number | null; limite_risco: number; faltam_risco: number
  dias_maior_atraso: number; status_carteira: StatusCarteira
}

export interface Migracao {
  cliente_id: number; codigo: string; cliente: string; regiao_id: number; regiao: string; vendedor_id: number; vendedor: string
  canal: string; segmento_de: string; mm3_de: number; segmento_para: string; mm3_para: number; status_para: string
  passos: number; mes_mudanca: string | null; motivo: string | null; receita_3m: number; gtn_de: number; gtn_para: number; delta_rs: number
}

export interface IndicadorCliente {
  cliente_id: number; codigo: string; cliente: string; regiao_id: number; vendedor_id: number; vendedor: string; segmento: string
  parcial: boolean; mix: number | null; mix_ok: boolean; crescimento: number | null; crescimento_ok: boolean
  /** Nulo quando a Pontualidade do trimestre ainda está pendente na base do financeiro. */
  pontualidade: number | null; pontualidade_ok: boolean | null
  sellout: number | null; sellout_ok: boolean; extras: number; receita_base: number
}

export interface Antifraude {
  cliente_id: number; codigo: string; cliente: string; vendedor_id: number; segmento: string; indicador: string; valor: number
  litros_trimestre: number; litros_seguintes: number; litros_ano_anterior: number; variacao: number; regra: string; valor_retido: number
}

/** Situação do último lote da base externa do financeiro (v_p1_base_financeiro_status; vazia para quem não vê gestão). */
export interface BaseFinanceiro {
  lote: string; data_corte: string; recebido_em: string; clientes: number; idade_corte_dias: number
  situacao: 'em_dia' | 'atrasada'; alerta: string | null
}

/** Trava de adimplência por cliente, lida da base do financeiro (v_p1_adimplencia_cliente). */
export interface AdimplenciaCliente {
  cliente_id: number; codigo: string; cliente: string; lote: string; data_corte: string; situacao_base: string
  vencido_mais_30: boolean; dias_maior_atraso: number; titulos_em_aberto: number
  trava: 'travado' | 'aguardando_financeiro' | 'liberado'
}

/** Pontualidade por cliente e trimestre, lida da base do financeiro (v_p1_pontualidade). */
export interface PontualidadeBase {
  cliente_id: number; trimestre: string; meses_na_base: number; titulos_vencidos: number; pagos_ate_3_dias: number
  valor: number | null; pendente: boolean; atingido: boolean
}

export interface PrecoLiquido {
  cliente_id: number; cliente_codigo: string; cliente: string; segmento_vigente: string; segmento: string; sku_id: number
  sku_codigo: string; sku_descricao: string; familia: string; qualidade: string; lista: number; pct_base: number
  pct_extras: number; pct_politica: number; teto_aplicado: boolean; extras_vigentes: string[]; pct_excecao: number
  excecao_codigo: string | null; pct_rebate: number; rebate_da_campanha: boolean; campanha: string; pct_coop: number
  pct_prazo: number; prazo_dias: number; rs_politica: number; rs_excecao: number; rs_rebate: number; rs_coop: number
  rs_prazo: number; liquido: number; gtn: number; abaixo_piso: boolean; custo: number | null; margem: number | null
  preco_piso: number | null; folga: number | null; politica_max_no_piso: number | null
}

export interface Sensibilidade { fator: number; pct_politica: number; liquido: number; margem: number | null; abaixo_piso: boolean }

export interface Excecao {
  id: number; codigo: string; cliente_id: number; cliente_codigo: string; cliente: string; regiao_id: number; vendedor_id: number
  vendedor: string; sku_id: number | null; sku_codigo: string | null; familia: string | null; ref_sku_codigo: string
  ref_sku_descricao: string; desconto_extra_pp: number; motivo: string; justificativa: string; contrapartida: string
  contrapartida_litros_mes: number; evidencia_path: string | null; validade_inicio: string; validade_fim: string; status: string
  solicitado_por: string; solicitado_em: string; valor_estimado: number; renovacao_de_codigo: string | null; renovacoes: number
  segmento: string; politica: number; total: number; passa_teto: boolean; lista: number; liquido_sem: number; liquido_com: number
  abaixo_piso: boolean; margem_sem: number | null; margem_com: number | null; litros_ultimo_mes: number
  etapa_papel: string | null; etapa_prazo: string | null
}

export interface EtapaExcecao {
  id: number; excecao_id: number; ordem: number; papel: string; aprovador: string | null; status: string
  prazo: string | null; decidido_em: string | null; motivo: string | null
}

export interface PreviaExcecao {
  cliente_id: number; sku_id: number; sku_codigo: string; sku_descricao: string; familia: string; politica: number; total: number
  passa_teto: boolean; liquido_sem: number; liquido_com: number; abaixo_piso: boolean; margem_sem: number | null
  margem_com: number | null; valor_estimado: number; cadeia: string[]
}

export interface MargemSkuSegmento {
  sku_id: number; codigo: string; descricao: string; familia: string; marca: string; qualidade: string; categoria: string
  tipo_produto: string; lista: number; custo: number; custo_sobre_lista: number; segmento: string; ordem: number
  cenario: 'base' | 'maximo'; politica: number; liquido: number; margem: number; fura_piso: boolean; gtn: number
  politica_max_no_piso: number; gtn_maximo_antes_do_piso: number
}

export interface ExposicaoSku {
  sku_id: number; litros: number; receita_bruta: number; clientes: number; pior_margem: number
  pior_cliente_codigo: string; pior_cliente: string; clientes_total: number
}

export interface ExposicaoLinha {
  sku_id: number; cliente_id: number; cliente_codigo: string; cliente: string; segmento: string; politica: number
  litros: number; receita_bruta: number; liquido: number; margem: number
}

export interface SkuResumo { id: number; codigo: string; descricao: string; familia: string; qualidade: string; preco_lista_litro: number }

/* ------------------------------------------------------------ leituras */

export function usePoliticaClientes() {
  return useConsulta(['f5-politica-clientes'], async () =>
    exigir<PoliticaCliente[]>(await supabase.from('v_f5_politica_cliente').select('*').order('nome_fantasia')))
}

export function useMigracao(de: string, para: string, ativo = true) {
  return useConsulta(['f5-migracao', de, para], () => rpc<Migracao>('fn_f5_migracao', { p_de: de, p_para: para }), ativo)
}

export function useIndicadores(trimestre: string) {
  return useConsulta(['f5-indicadores', trimestre], () => rpc<IndicadorCliente>('fn_f5_indicadores', { p_trimestre: trimestre }))
}

/** Último lote da base do financeiro; null quando o perfil não vê (vendedor) ou ainda não há lote. */
export function useBaseFinanceiro() {
  return useConsulta(['p1-base-financeiro'], async () =>
    exigir<BaseFinanceiro | null>(await supabase.from('v_p1_base_financeiro_status').select('*').maybeSingle()))
}

/** Trava de adimplência por cliente (id → linha). */
export function useAdimplencia() {
  return useConsulta(['p1-adimplencia'], async () => {
    const linhas = await todasAsLinhas<AdimplenciaCliente>((de, ate) => supabase.from('v_p1_adimplencia_cliente').select('*').order('cliente_id').range(de, ate))
    return new Map(linhas.map((l) => [l.cliente_id, l]))
  })
}

/** Pontualidade da base do financeiro no trimestre (id do cliente → linha). Sem linha = mês ainda fora da base (pendente). */
export function usePontualidade(trimestre: string) {
  return useConsulta(['p1-pontualidade', trimestre], async () => {
    const linhas = await todasAsLinhas<PontualidadeBase>((de, ate) => supabase.from('v_p1_pontualidade').select('*').eq('trimestre', trimestre).order('cliente_id').range(de, ate))
    return new Map(linhas.map((l) => [l.cliente_id, l]))
  })
}

/** Situação na carteira considerando a base do financeiro: base atrasada segura a subida ("Aguardando financeiro"). */
export function situacaoCarteira(c: Pick<PoliticaCliente, 'status_carteira' | 'status_segmento'>, trava?: AdimplenciaCliente['trava']): StatusCarteira {
  if (c.status_segmento === 'Aguardando financeiro' || trava === 'aguardando_financeiro') {
    return c.status_carteira === 'em_risco' || c.status_carteira === 'estavel' ? c.status_carteira : 'aguardando_financeiro'
  }
  return c.status_carteira
}

export function useAntifraude() {
  return useConsulta(['f5-antifraude'], () => rpc<Antifraude>('fn_f5_antifraude'))
}

export interface ParamsPreco { cliente: string; sku: string; extras: string[] | null; segmento: string | null; comRebate: boolean }

export function usePrecoLiquido(p: ParamsPreco | null) {
  return useConsulta(['f5-preco', p], async () => {
    if (!p) return null
    const r = await rpc<PrecoLiquido>('fn_f5_preco_liquido', {
      p_cliente: p.cliente, p_sku: p.sku, p_extras: p.extras, p_segmento: p.segmento, p_com_rebate: p.comRebate,
    })
    return r[0] ?? null
  }, Boolean(p))
}

export function useSensibilidade(cliente: string | null, sku: string | null) {
  return useConsulta(['f5-sensibilidade', cliente, sku], () => rpc<Sensibilidade>('fn_f5_sensibilidade', { p_cliente: cliente, p_sku: sku }),
    Boolean(cliente && sku))
}

export function useSkus() {
  return useConsulta(['f5-skus'], async () =>
    exigir<SkuResumo[]>(await supabase.from('sku').select('id, codigo, descricao, familia, qualidade, preco_lista_litro').order('codigo')))
}

export function useExcecoes() {
  return useConsulta(['f5-excecoes'], () => rpc<Excecao>('fn_f5_excecoes'))
}

export function useEtapasExcecao(excecaoId: number | null) {
  return useConsulta(['f5-etapas', excecaoId], async () =>
    exigir<EtapaExcecao[]>(await supabase.from('excecao_aprovacao').select('*').eq('excecao_id', excecaoId ?? 0).order('ordem')),
  excecaoId !== null)
}

/** Litros por mês do SKU ou da linha de uma exceção (contrapartida mês a mês). */
export function useContrapartida(x: Excecao | null) {
  return useConsulta(['f5-contrapartida', x?.codigo], async () => {
    if (!x) return []
    let skus = x.sku_id ? [x.sku_id] : []
    if (!x.sku_id && x.familia) {
      skus = exigir<{ id: number }[]>(await supabase.from('sku').select('id').eq('familia', x.familia)).map((s) => s.id)
    }
    const linhas = exigir<{ mes: string; litros: number }[]>(await supabase.from('venda_mensal').select('mes, litros')
      .eq('cliente_id', x.cliente_id).in('sku_id', skus).gte('mes', '2026-05-01').order('mes'))
    const porMes = new Map<string, number>()
    linhas.forEach((l) => porMes.set(l.mes, (porMes.get(l.mes) ?? 0) + Number(l.litros)))
    return [...porMes.entries()].map(([mes, litros]) => ({ mes, litros }))
  }, Boolean(x))
}

export function useMargemSkus() {
  return useConsulta(['f5-margem-skus'], () => todasAsLinhas<MargemSkuSegmento>((de, ate) =>
    supabase.from('v_f5_margem_sku_segmento').select('*').order('sku_id').order('ordem').order('cenario').range(de, ate)))
}

export function useExposicaoSku() {
  return useConsulta(['f5-exposicao-sku'], () => rpc<ExposicaoSku>('fn_f5_margem_exposicao_sku'))
}

export function useExposicaoLinhas(skuId: number | null) {
  return useConsulta(['f5-exposicao', skuId], () => rpc<ExposicaoLinha>('fn_f5_margem_exposicao', { p_sku_id: skuId }), skuId !== null)
}

/* ------------------------------------------------------------ escritas */

export interface NovaExcecao {
  cliente: string; sku: string | null; familia: string | null; pp: number; motivo: string; justificativa: string
  litrosMes: number; inicio: string; fim: string; evidencia: string | null
}

export async function previaExcecao(n: Pick<NovaExcecao, 'cliente' | 'sku' | 'familia' | 'pp' | 'litrosMes' | 'inicio' | 'fim'>): Promise<PreviaExcecao | null> {
  const r = await rpc<PreviaExcecao>('fn_f5_previa_excecao', {
    p_cliente: n.cliente, p_sku: n.sku, p_familia: n.familia, p_pp: n.pp, p_litros_mes: n.litrosMes, p_inicio: n.inicio, p_fim: n.fim,
  })
  return r[0] ?? null
}

export function useSolicitarExcecao() {
  return useMutacaoInvalida(async (n: NovaExcecao) => exigir<string>(await supabase.rpc('fn_f5_solicitar_excecao', {
    p_cliente: n.cliente, p_sku: n.sku, p_familia: n.familia, p_pp: n.pp, p_motivo: n.motivo, p_justificativa: n.justificativa,
    p_litros_mes: n.litrosMes, p_inicio: n.inicio, p_fim: n.fim, p_evidencia: n.evidencia,
  })))
}

export function useDecidirExcecao() {
  return useMutacaoInvalida(async (a: { codigo: string; decisao: 'aprovar' | 'devolver' | 'recusar'; motivo?: string }) =>
    exigir<string>(await supabase.rpc('fn_f5_decidir_excecao', { p_codigo: a.codigo, p_decisao: a.decisao, p_motivo: a.motivo ?? null })))
}
