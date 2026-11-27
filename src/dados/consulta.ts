/** Camada de leitura: TanStack Query sobre o Supabase local, com a persona na chave do cache. */
import { useMutation, useQuery, useQueryClient, type QueryClient, type UseQueryResult } from '@tanstack/react-query'
import { supabase, exigir } from '@/lib/supabase'
import { useSessao } from '@/lib/sessao'
import { HOJE, PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'

export interface OpcoesConsulta { staleTime?: number; gcTime?: number; retry?: number | boolean }

export function useConsulta<T>(chave: readonly unknown[], buscar: () => Promise<T>, ativo = true, opcoes: OpcoesConsulta = {}): UseQueryResult<T> {
  const { perfil } = useSessao()
  return useQuery({ queryKey: [perfil?.userId, ...chave], queryFn: buscar, enabled: ativo && Boolean(perfil), ...opcoes })
}

/** Chama uma função RPC e devolve as linhas. */
export async function rpc<T>(nome: string, args: Record<string, unknown> = {}): Promise<T[]> {
  return exigir<T[]>(await supabase.rpc(nome, args))
}

/* ------------------------------------------------------------ tipos das funções da F3 */

export interface Cascata {
  receita_bruta: number; politica: number; acordos_comerciais: number
  promocao_ativacao: number; compensacoes_operacionais: number; receita_liquida: number
}
export interface KpisDiretoria {
  investimento: number; orcamento: number; pct_orcamento: number; trade_sobre_rl: number
  roi_ga_ingenuo: number; roi_ga_liquido: number; passivo_aberto: number; passivo_30d: number; trade_sobre_rb: number
}
export interface PerformanceGrupos { cs_custo_litro_incremental: number; ops_pct_recuperado: number }
export interface SituacaoCampanha { clientes: number; na_meta: number; projetam_bater: number; semanas_restantes: number }
/** Alertas da P1 (fn_alertas_diretoria): NC aguardando, provisão, campanhas em aprovação e base do financeiro. */
export interface AlertasDiretoria {
  maquinas_sem_tingir: number; nc_aguardando: number; nc_aguardando_valor: number; nc_aguardando_30d: number
  aguardando_provisao: number; campanhas_em_aprovacao: number; base_financeiro_lote: string | null
  base_financeiro_corte: string | null; base_financeiro_situacao: string | null
}
export interface PendenciaAprovacao {
  papel: string; prazo: string; acao_id: number; codigo: string; tipo_verba: string; tipo_nome: string
  cliente_id: number; cliente: string; valor: number; metrica_prevista: string | null
  roi_previsto_ingenuo: number | null; roi_previsto_liquido: number | null
}
export interface VendedorVerba { vendedor_id: number; vendedor: string; verba: number; margem_incremental: number }

const PER = { p_inicio: PERIODO_INICIO, p_fim: PERIODO_FIM }

export function useCascata() {
  return useConsulta(['cascata'], async () => (await rpc<Cascata>('fn_cascata_gtn', PER))[0] ?? null)
}
export function useKpisDiretoria() {
  return useConsulta(['kpis'], async () => (await rpc<KpisDiretoria>('fn_kpis_diretoria', PER))[0] ?? null)
}
export function usePerformanceGrupos() {
  return useConsulta(['grupos'], async () => (await rpc<PerformanceGrupos>('fn_performance_grupos', PER))[0] ?? null)
}
export function useSituacaoCampanha(codigo: string) {
  return useConsulta(['campanha-situacao', codigo], async () => (await rpc<SituacaoCampanha>('fn_campanha_situacao', { p_codigo: codigo }))[0] ?? null)
}
export function useAlertasDiretoria() {
  return useConsulta(['alertas'], async () => (await rpc<AlertasDiretoria>('fn_alertas_diretoria'))[0] ?? null)
}
export function useVendedores() {
  return useConsulta(['vendedores'], () => rpc<VendedorVerba>('fn_vendedores', PER))
}
export function usePendencias(papel?: string) {
  return useConsulta(['pendencias', papel], async () => {
    let q = supabase.from('v_pendencias_aprovacao').select('*').order('prazo')
    if (papel) q = q.eq('papel', papel)
    return exigir<PendenciaAprovacao[]>(await q)
  })
}

/* ------------------------------------------------------------ views da F4 */

export interface ClienteLinha {
  id: number; codigo: string; slug: string; nome_fantasia: string; razao_social: string; grupo_economico: string
  canal: string; tipo_loja: string; cidade: string; uf: string; classe_risco: number; flag_tinting: boolean
  regiao_id: number; regiao: string; vendedor_id: number; vendedor: string; mm3: number; segmento: string
  status_segmento: string; proximo_segmento: string | null; piso_proximo: number | null; faltam_mm3: number | null
  perto_de_subir: boolean; verba_disponivel: number
}

export interface AcaoLinha {
  id: number; codigo: string; verba_id: number | null; verba_codigo: string | null; cliente_id: number
  cliente_codigo: string; cliente: string; regiao_id: number; vendedor_id: number; vendedor: string
  tipo_verba: string; tipo_nome: string; grupo: 'acordos' | 'promocao' | 'compensacoes'; logica: string; objetivo: string
  valor: number; inicio: string; fim: string; status: string; id_operacoes: string | null; caminho: 'A' | 'B' | 'C' | null
  nc_numero: string | null; nc_emissao: string | null; metrica_prevista: string | null; clausula_devolucao: boolean | null; criada_em: string; criada_por: string
  etapa_papel: string | null; etapa_prazo: string | null; roi_prev_ingenuo: number | null
  roi_prev_liquido: number | null; roi_real_ingenuo: number | null; roi_real_liquido: number | null; desde: string
  /** Linha de produto da ação L1; nula na ação para a loja toda. */
  familia_alvo: string | null
}

export interface CarteiraLinha {
  verba_id: number; codigo: string; cliente_id: number; cliente_codigo: string; cliente: string; regiao_id: number
  vendedor_id: number; vendedor: string; segmento: string | null; tipo_verba: string; tipo_nome: string
  grupo: 'acordos' | 'promocao'; origem: string; campanha: string | null; valor: number; competencia: string; validade: string
  disponivel: number; comprometido: number; nc_emitida: number; expirado: number; ajustado: number; dias_para_vencer: number
}

export interface CarteiraResumo {
  grupo: 'acordos' | 'promocao'; disponivel: number; comprometido: number; vence_30: number; verbas_vence_30: number
  clientes_com_saldo: number; nc_emitida_periodo: number
}

export interface ClaimLinha {
  id: number; codigo: string; cliente_id: number; cliente_codigo: string; cliente: string; regiao_id: number
  vendedor_id: number; tipo_verba: string; tipo_nome: string; logica: string; aberto_por: 'C' | 'S'; nf: string
  valor_solicitado: number; valor_aceito: number; valor_disputado: number; valor_recuperado: number; status: string
  responsavel_papel: string; causa_raiz: string | null; aberto_em: string; fechado_em: string | null
  competencia: string; motivo_recusa: string | null; prazo_analise: string; dias_para_resolver: number | null
}

export interface PrebateLinha {
  acao_id: number; codigo: string; status_acao: string; clausula_devolucao: boolean | null; cliente_id: number
  cliente_codigo: string; cliente: string; vendedor_id: number; vendedor: string; adiantado: number
  meta_litros: number; realizado_litros: number; atingimento: number; projecao: number | null; ganho: number
  saldo_devolver: number; valor_devolvido: number | null
  /** ativo, quitado, clawback_aberto (aguarda a marcação do Controller), devolvido, devolvido_parcial, nao_devolvido */
  status: string; marcacao: string | null; inicio: string; fim: string; clawback_aberto_em: string | null
  marcado_em: string | null; marcado_por: string | null; pode_marcar: boolean
}

/** Item de extração para Operações (v_f4_pagamento na P1): a saída é sempre a nota de crédito. */
export interface PagamentoLinha {
  id: number; extracao: string; data_corte: string; item: string; id_operacoes: string | null; tipo_nome: string
  cliente_id: number; cliente: string; valor: number; situacao: string; nc_numero: string | null; nc_emissao: string | null
  nc_valor: number | null
}

export interface RoiLinha {
  acao_id: number; codigo: string; cliente_id: number; cliente: string; vendedor_id: number; vendedor: string
  tipo_verba: string; tipo_nome: string; grupo: string; logica: string; inicio: string; fim: string
  baseline_l: number; real_l: number; ib_l: number; pf_l: number; cn_l: number; ajuste_did_l: number; il_l: number
  mc_litro: number; custo: number; mi_ingenua: number; mi_liquida: number; roi_ingenuo: number; roi_liquido: number
  fechado_em: string
}

export interface CampanhaClienteLinha {
  campanha_id: number; campanha_codigo: string; campanha: string; inicio: string; fim: string; metrica: string
  campanha_status: string; cliente_id: number; cliente_codigo: string; cliente: string; regiao_id: number
  vendedor_id: number; vendedor: string; segmento_congelado: string; multiplicador: number; taxa_efetiva: number
  meta_litros: number; realizado_litros: number; projecao_litros: number; litros_liquidos: number | null
  litros_incrementais: number | null; atingimento: number | null; atingiu: boolean | null; valor_verba: number | null
  apuracao_status: string | null; deadweight: number | null; custo_litro_incremental: number | null
}

export interface CampanhaResumo {
  campanha_id: number; campanha_codigo: string; campanha: string; inicio: string; fim: string; metrica: string
  campanha_status: string; clientes: number; na_meta: number; projetam_bater: number; verba: number
  custo_litro_incremental: number | null; deadweight: number | null; clientes_deadweight_90: number
}

/** Busca todas as linhas de uma consulta em páginas de 1.000 (limite do PostgREST local). */
export async function todasAsLinhas<T>(montar: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const linhas: T[] = []
  for (let de = 0; ; de += 1000) {
    const r = await montar(de, de + 999)
    if (r.error) throw new Error(r.error.message)
    linhas.push(...((r.data ?? []) as T[]))
    if (!r.data || r.data.length < 1000) return linhas
  }
}

export function useClientes() {
  return useConsulta(['clientes'], async () => exigir<ClienteLinha[]>(await supabase.from('v_f4_cliente').select('*').order('nome_fantasia')))
}

export function useCarteiraResumo() {
  return useConsulta(['carteira-resumo'], async () => exigir<CarteiraResumo[]>(await supabase.from('v_f4_carteira_resumo').select('*')))
}

export function useCarteiraAberta() {
  return useConsulta(['carteira-aberta'], () => todasAsLinhas<CarteiraLinha>((de, ate) =>
    supabase.from('v_f4_carteira').select('*').gte('validade', HOJE).order('validade').order('verba_id').range(de, ate)))
}

export function useAcoesAbertas() {
  return useConsulta(['acoes-abertas'], async () => exigir<AcaoLinha[]>(await supabase.from('v_f4_acao').select('*')
    .not('status', 'in', '(nc_emitida,roi_fechado,reprovada,cancelada)').order('desde', { ascending: false })))
}

export function useCampanhasResumo() {
  return useConsulta(['campanhas-resumo'], async () => exigir<CampanhaResumo[]>(await supabase.from('v_f4_campanha_resumo').select('*').order('inicio')))
}

/**
 * Invalida as consultas cuja chave (depois do usuário) começa por um dos prefixos; sem prefixos, invalida todas.
 * Devolve a promessa do invalidateQueries: a mutação só resolve depois do refetch das consultas ativas.
 */
export function invalidarPorPrefixo(qc: QueryClient, prefixos?: readonly string[]): Promise<void> {
  if (!prefixos) return qc.invalidateQueries()
  return qc.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey[1]
      return typeof k === 'string' && prefixos.some((p) => k.startsWith(p))
    },
  })
}

/** Mutação que espera o refetch antes de resolver; `prefixos` limita o que é invalidado (escritas da F6). */
export function useMutacaoInvalida<A, R>(fn: (a: A) => Promise<R>, prefixos?: readonly string[]) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => invalidarPorPrefixo(qc, prefixos) })
}
