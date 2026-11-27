/**
 * Leitura e escrita do Simulador de cenários (F6). Toda conta vem das funções fn_f6_* da migração
 * 20261108170100_f6_simulador_calendario.sql, que reaproveitam os motores existentes; a tela não calcula
 * nada além de formatar e somar diferenças já devolvidas pelo banco. O simulador é sandbox: só grava cenários.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase, exigir } from '@/lib/supabase'
import { useSessao } from '@/lib/sessao'
import { rpc, useConsulta, useMutacaoInvalida } from './consulta'

export type Segmento = 'COPPER' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'
export const SEGMENTOS: Segmento[] = ['COPPER', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM']

export interface AcaoPlanejada { cliente: string; tipo: string; familia: string; valor: number; inicio: string; fim: string }

/** Alavancas do cenário (ficha 1.1). Campos ausentes = plano atual. */
export interface Alavancas {
  campanha?: string
  pontos_meta?: number
  taxa_base?: number | null
  multiplicadores?: Partial<Record<Segmento, number>>
  reacao?: number
  descontos?: Partial<Record<Segmento, number>>
  acoes?: AcaoPlanejada[]
}

/** Alavancas normalizadas pelo banco (todos os segmentos preenchidos). */
export interface AlavancasNormais {
  campanha: string; pontos_meta: number; taxa_base: number | null; reacao: number
  multiplicadores: Record<Segmento, number>; descontos: Record<Segmento, number>; acoes: AcaoPlanejada[]
}

export interface Cascata { receita_bruta: number; politica: number; investimento: number; receita_liquida: number; orcamento: number; pct_orcamento: number; trade_rl: number }

export interface ClienteMuda {
  cliente_id: number; codigo: string; cliente: string; segmento: Segmento; meta: number; meta_nova: number; litros: number
  ano_anterior: number; rebate: number; rebate_novo: number; bate: boolean; bate_novo: boolean; acelera: boolean
}

export interface CampanhaSim {
  codigo: string; nome: string; status: 'ativa' | 'apurada' | 'encerrada'; inicio: string; fim: string; metrica: string; taxa_base: number
  na_cascata: boolean; clientes: number; bate: number; bate_novo: number; aceleram: number; rebate: number; rebate_novo: number; delta: number
  custo_litro: number | null; custo_litro_novo: number | null; deadweight: number | null; deadweight_novo: number | null
  litros_premiados: number | null; litros_premiados_novo: number | null; incrementais: number | null; incrementais_novo: number | null
  crescimento_pedido: number | null; crescimento_pedido_novo: number | null
  mudam?: ClienteMuda[]; atingimento?: number[]
}

export interface SegmentoPolitica {
  segmento: Segmento; ordem: number; desconto_atual: number; desconto_novo: number; receita_bruta: number; litros: number
  politica: number; delta: number; clientes: number; clientes_no_teto: number
  margem_litro: number | null; margem_litro_nova: number | null; litros_equilibrio: number | null
}

export interface PrevisaoAcao {
  ordem: number; cliente_id: number | null; cliente_codigo: string | null; cliente: string | null; tipo: string | null; tipo_nome: string | null
  familia: string | null; valor: number; inicio: string | null; fim: string | null; p10: number | null; p50: number | null; p90: number | null
  ingenuo: number | null; prob_negativo: number | null; confianca: 'alta' | 'media' | 'baixa' | null; extrapola: boolean | null
  baseline_l: number | null; mc_litro: number | null; intensidade: number | null; margem_p50: number | null; erro: string | null
}

export interface ResultadoSim {
  alavancas?: AlavancasNormais
  versao_modelo: string | null
  periodo: { inicio: string; fim: string }
  base: Cascata
  cenario: Cascata
  campanha: CampanhaSim
  politica: { delta: number; mexida: boolean; segmentos?: SegmentoPolitica[]; skus_abaixo_piso: number; skus_abaixo_piso_novo: number }
  acoes: PrevisaoAcao[]
  carteira: PrevisaoAcao | null
  fora_cascata: { rebate: number; acoes: number }
  calculado_em: string
}

export interface CenarioLinha {
  id: number; codigo: string; nome: string; autor_nome: string | null; papel: string; compartilhado: boolean
  arquivado_em: string | null; alavancas: AlavancasNormais; resultado: ResultadoSim | null
  criado_em: string; atualizado_em: string; meu: boolean; desatualizado: boolean
}

export interface ClienteOpcao { codigo: string; nome_fantasia: string }
export interface TipoOpcao { codigo: string; nome: string }

/* ---------------------------------------------------------------- leituras */

export function useCenarios() {
  return useConsulta(['simulador-cenarios'], async () =>
    exigir<CenarioLinha[]>(await supabase.from('v_f6_simulador_cenario').select('*').order('codigo')))
}

/** Simula sem gravar. Mantém o último resultado válido enquanto recalcula (estado "desatualizado" da ficha 0.4). */
export function useSimulacao(alavancas: Alavancas | null) {
  const { perfil } = useSessao()
  return useQuery({
    queryKey: [perfil?.userId, 'simulacao', alavancas],
    queryFn: async () => exigir<ResultadoSim>(await supabase.rpc('fn_f6_simular', { p_alavancas: alavancas ?? {} })),
    enabled: Boolean(perfil) && alavancas !== null,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  })
}

/** Simula vários cenários (Comparar): uma chamada por cenário, sempre com o modelo vigente. */
export function useSimulacoes(lista: { chave: string; alavancas: Alavancas }[]) {
  return useConsulta(['simulacoes', lista], async () => Promise.all(lista.map(async (c) => ({
    chave: c.chave, resultado: exigir<ResultadoSim>(await supabase.rpc('fn_f6_simular', { p_alavancas: c.alavancas })),
  }))), lista.length > 0, { staleTime: 5 * 60_000, retry: false })
}

/** Mesma ação com outros valores (sensibilidade do bloco de ações planejadas). */
export function useSensibilidadeValor(acao: AcaoPlanejada | null, fracoes: number[]) {
  const acoes = acao ? fracoes.map((f) => ({ ...acao, valor: Math.max(100, Math.round(acao.valor * f)) })) : []
  return useConsulta(['simulador-sensibilidade', acoes], async () => {
    const linhas = await Promise.all(acoes.map((a) => rpc<PrevisaoAcao>('fn_f6_prever_carteira', { p_acoes: [a] })))
    return linhas.map((l) => l.find((x) => x.ordem === 1) ?? null)
  }, acoes.length > 0, { staleTime: 5 * 60_000, retry: false })
}

export function useOpcoesAcao() {
  return useConsulta(['simulador-opcoes'], async () => {
    const [clientes, tipos, familias] = await Promise.all([
      supabase.from('v_f4_cliente').select('codigo, nome_fantasia').order('nome_fantasia'),
      supabase.from('tipo_verba').select('codigo, nome').eq('logica', 'L1').eq('origem', 'carteira').order('nome'),
      supabase.from('sku').select('familia').order('familia'),
    ])
    return {
      clientes: exigir<ClienteOpcao[]>(clientes),
      tipos: exigir<TipoOpcao[]>(tipos),
      familias: [...new Set(exigir<{ familia: string }[]>(familias).map((f) => f.familia))],
    }
  }, true, { staleTime: 30 * 60_000 })
}

export function useCampanhasOpcoes() {
  return useConsulta(['simulador-campanhas'], async () =>
    exigir<{ codigo: string; nome: string; status: string; inicio: string; fim: string }[]>(
      await supabase.from('campanha').select('codigo, nome, status, inicio, fim').order('inicio', { ascending: false })), true, { staleTime: 30 * 60_000 })
}

/* ---------------------------------------------------------------- escritas (com lock no banco) */

// cenários e trilha de auditoria (as escritas gravam na trilha); o resto do cache fica
const PREFIXOS_SIMULADOR = ['simulador-cenarios', 'f6-trilha'] as const

export function useSalvarCenario() {
  return useMutacaoInvalida(async (a: { id: number | null; nome: string; alavancas: Alavancas; compartilhado?: boolean | null }) =>
    (await rpc<{ id: number; codigo: string }>('fn_f6_salvar_cenario', {
      p_id: a.id, p_nome: a.nome, p_alavancas: a.alavancas, p_compartilhado: a.compartilhado ?? null,
    }))[0], PREFIXOS_SIMULADOR)
}

export function useCompartilharCenario() {
  return useMutacaoInvalida(async (a: { id: number; compartilhado: boolean }) =>
    exigir<null>(await supabase.rpc('fn_f6_compartilhar_cenario', { p_id: a.id, p_compartilhado: a.compartilhado })), PREFIXOS_SIMULADOR)
}

export function useArquivarCenario() {
  return useMutacaoInvalida(async (id: number) => exigir<null>(await supabase.rpc('fn_f6_arquivar_cenario', { p_id: id })), PREFIXOS_SIMULADOR)
}

export function useDuplicarCenario() {
  return useMutacaoInvalida(async (id: number) => (await rpc<{ id: number; codigo: string }>('fn_f6_duplicar_cenario', { p_id: id }))[0], PREFIXOS_SIMULADOR)
}
