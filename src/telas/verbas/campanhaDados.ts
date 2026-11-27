/**
 * Campanhas na P1: criação por Trade Marketing ou RGM, aprovação em paralelo (Trade, RGM ou Pricing,
 * Controller e Diretoria, com Operações em ciência; a etapa da área de quem cria já entra aprovada ao criar),
 * publicação e ID do agreement informado por Operações.
 * Leitura de v_p1_campanha e v_p1_campanha_aprovacao; escritas pelas funções fn_p1_* (desfeitas pelo Resetar demo).
 */
import { supabase, exigir } from '@/lib/supabase'
import { useConsulta, useMutacaoInvalida } from '@/dados/consulta'
import type { Tom } from '@/componentes/base'
import { tr } from '@/lib/idioma'

export interface CampanhaP1 {
  id: number; codigo: string; nome: string; descricao: string | null; tipo_verba: string; tipo_nome: string
  caminho: string | null; inicio: string; fim: string; taxa_base: number; metrica: string; status: string
  status_rotulo: string; id_operacoes: string | null; criada_por: string | null; criada_em: string | null
  publicada_em: string | null; id_informado_em: string | null; participantes: number; aprovadas: number; etapas: number
  pendentes: string[] | null; prazo_pendente: string | null; pode_decidir: boolean; pode_informar_id: boolean
}

export interface AprovacaoCampanha {
  id: number; campanha_id: number; campanha_codigo: string; campanha: string; campanha_status: string
  etapa: 'trade' | 'rgm_pricing' | 'controller' | 'diretoria' | 'operacoes'; etapa_rotulo: string
  status: 'pendente' | 'aprovado' | 'reprovado' | 'ciencia' | 'ciente'; papel: string | null; aprovador: string | null
  prazo: string | null; decidido_em: string | null; motivo: string | null; sla_estourado: boolean; pode_decidir: boolean
  ao_criar: boolean
}

/** Status de campanha com ícone e palavra (nunca só cor). */
export const STATUS_CAMPANHA: Record<string, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: tr('Rascunho', 'Draft'), tom: 'neutro' },
  em_aprovacao: { rotulo: tr('Em aprovação', 'In approval'), tom: 'acento' },
  publicada: { rotulo: tr('Aguardando agreements', 'Awaiting agreements'), tom: 'atencao' },
  ativa: { rotulo: tr('Ativa', 'Active'), tom: 'ok' },
  apurada: { rotulo: tr('Apurada', 'Settled'), tom: 'info' },
  encerrada: { rotulo: tr('Encerrada', 'Closed'), tom: 'neutro' },
  reprovada: { rotulo: tr('Reprovada', 'Rejected'), tom: 'critico' },
}

/** Status que ainda não têm clientes apurados: o detalhe mostra o fluxo de aprovação. */
export const EM_FLUXO = ['rascunho', 'em_aprovacao', 'publicada', 'reprovada']

/** Tipos que uma campanha gera (fn_p1_criar_campanha). */
export const TIPOS_CAMPANHA = [
  { codigo: 'REBATE', nome: tr('Rebate', 'Rebate'), caminho: 'A' },
  { codigo: 'VOLUME_GROWTH', nome: tr('Crescimento de volume', 'Volume Growth'), caminho: 'A' },
  { codigo: 'COOP', nome: tr('Co-Op (contrato de marketing)', 'Co-Op (marketing contract)'), caminho: 'B' },
  { codigo: 'DISPLAY', nome: tr('Display (contrato de imagem)', 'Display (visibility contract)'), caminho: 'B' },
] as const

const PREFIXOS = ['campanha', 'fila-campanhas', 'fila-agreements']

export function useCampanhasP1() {
  return useConsulta(['campanhas-p1'], async () => exigir<CampanhaP1[]>(await supabase.from('v_p1_campanha').select('*').order('inicio', { ascending: false })))
}

export function useCampanhaP1(codigo: string | undefined) {
  return useConsulta(['campanha-p1', codigo], async () => exigir<CampanhaP1 | null>(await supabase.from('v_p1_campanha').select('*').eq('codigo', codigo ?? '').maybeSingle()), Boolean(codigo))
}

export function useAprovacoesCampanha(codigo: string | undefined) {
  return useConsulta(['campanha-aprovacoes', codigo], async () => exigir<AprovacaoCampanha[]>(await supabase.from('v_p1_campanha_aprovacao').select('*')
    .eq('campanha_codigo', codigo ?? '').order('id')), Boolean(codigo))
}

export interface NovaCampanha {
  nome: string; tipo: string; inicio: string; fim: string; taxa: number; metrica: 'litros' | 'litros_premium'; descricao: string; enviar: boolean
}

export function useCriarCampanha() {
  return useMutacaoInvalida(async (c: NovaCampanha) => {
    const { data, error } = await supabase.rpc('fn_p1_criar_campanha', {
      p_nome: c.nome, p_tipo_verba: c.tipo, p_inicio: c.inicio, p_fim: c.fim, p_taxa_base: c.taxa, p_metrica: c.metrica,
      p_descricao: c.descricao.trim() || null, p_enviar: c.enviar,
    })
    if (error) throw new Error(error.message)
    return data as string
  }, PREFIXOS)
}

export function useEnviarCampanha() {
  return useMutacaoInvalida(async (codigo: string) => {
    const { data, error } = await supabase.rpc('fn_p1_enviar_campanha', { p_codigo: codigo })
    if (error) throw new Error(error.message)
    return data as string
  }, PREFIXOS)
}

export function useDecidirCampanha() {
  return useMutacaoInvalida(async ({ codigo, decisao, motivo }: { codigo: string; decisao: 'aprovar' | 'reprovar'; motivo?: string }) => {
    const { data, error } = await supabase.rpc('fn_p1_decidir_campanha', { p_codigo: codigo, p_decisao: decisao, p_motivo: motivo ?? null })
    if (error) throw new Error(error.message)
    return data as string
  }, PREFIXOS)
}

export function useInformarIdCampanha() {
  return useMutacaoInvalida(async ({ codigo, id }: { codigo: string; id: string }) => {
    const { data, error } = await supabase.rpc('fn_p1_informar_id_campanha', { p_codigo: codigo, p_id_operacoes: id })
    if (error) throw new Error(error.message)
    return data as string
  }, PREFIXOS)
}

/** Mesmo formato aceito pelo banco: letras, números e hífen, de 4 a 30 caracteres. */
export const FORMATO_ID = /^[A-Z0-9][A-Z0-9-]{3,29}$/
