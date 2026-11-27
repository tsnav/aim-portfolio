/**
 * Auditoria e anomalias (F6, revista na P1): leituras das views v_f6_* e funções fn_f6_*, decisão do caso e trilha.
 * P1: saem pagamento em dobro, dedução e devolução; entram o sinal de geotag (v_p1_geotag_sinal, só controle)
 * e a queda de volume depois da apuração. A recuperação acontece na extração para NC ou na verba.
 */
import { useQuery } from '@tanstack/react-query'
import type { Tom } from '@/componentes/base'
import { supabase, exigir } from '@/lib/supabase'
import { useSessao } from '@/lib/sessao'
import { PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'
import { rpc, useConsulta, useMutacaoInvalida } from './consulta'

/* ------------------------------------------------------------ regras e rótulos */

export type TipoAnomalia = 'geotag_distante' | 'evidencia_repetida' | 'queda_apos_apuracao' | 'prebate_sem_devolucao'
  | 'base_paralela' | 'evidencia_invalida'
export type StatusAnomalia = 'aberta' | 'em_analise' | 'confirmada' | 'descartada' | 'recuperada' | 'recuperada_parcial'
export type Decisao = 'confirmar_recuperar' | 'confirmar_sem_recuperacao' | 'descartar'
export type FormaRecuperacao = 'reter_extracao' | 'compensar_verba' | 'cancelar_acao'
export type Faixa = 'alto' | 'medio' | 'baixo'

/** Filas por tipo, na ordem da ficha, com a regra em uma frase. */
export const TIPOS: { tipo: TipoAnomalia; rotulo: string; regra: string }[] = [
  { tipo: 'geotag_distante', rotulo: 'Foto longe da loja', regra: 'A geotag da foto de evidência fica a mais de 5 km da loja ou a data da foto cai fora da janela da ação.' },
  { tipo: 'evidencia_repetida', rotulo: 'Evidência repetida', regra: 'Imagem igual à de outra ação, com nota de conformidade abaixo de 50.' },
  { tipo: 'queda_apos_apuracao', rotulo: 'Queda após apuração', regra: 'Os litros do mês seguinte à apuração ficam mais de 10% abaixo do mesmo mês do ano anterior.' },
  { tipo: 'prebate_sem_devolucao', rotulo: 'Prebate sem devolução', regra: 'Clawback com saldo a devolver há mais de 60 dias, sem marcação de devolvido.' },
  { tipo: 'base_paralela', rotulo: 'Base paralela', regra: 'Compra de base ÷ uso da máquina abaixo de 0,90 por 2 meses seguidos.' },
  { tipo: 'evidencia_invalida', rotulo: 'Evidência inválida', regra: 'Recusa por evidência inválida ou fraude na Central de Evidências (casos confirmados).' },
]
export const ROTULO_TIPO = Object.fromEntries(TIPOS.map((t) => [t.tipo, t.rotulo])) as Record<TipoAnomalia, string>

export const STATUS: Record<StatusAnomalia, { rotulo: string; tom: Tom }> = {
  aberta: { rotulo: 'Aberto', tom: 'atencao' },
  em_analise: { rotulo: 'Em análise', tom: 'info' },
  confirmada: { rotulo: 'Confirmado', tom: 'critico' },
  descartada: { rotulo: 'Descartado', tom: 'neutro' },
  recuperada: { rotulo: 'Recuperado', tom: 'ok' },
  recuperada_parcial: { rotulo: 'Recuperado em parte', tom: 'ok' },
}

export const FAIXA: Record<Faixa, { rotulo: string; tom: Tom; texto: string }> = {
  alto: { rotulo: 'Alto', tom: 'critico', texto: 'abre caso' },
  medio: { rotulo: 'Médio', tom: 'atencao', texto: 'fila de revisão' },
  baixo: { rotulo: 'Baixo', tom: 'neutro', texto: 'só registro' },
}

/** Faixas do score [proposta]: ≥ 60 Alto; 30 a 59 Médio; < 30 Baixo. */
export const CORTE_ALTO = 60
export const CORTE_MEDIO = 30
export function faixaDoScore(score: number): Faixa {
  return score >= CORTE_ALTO ? 'alto' : score >= CORTE_MEDIO ? 'medio' : 'baixo'
}

export const DECISAO: Record<Decisao, { rotulo: string; efeito: string }> = {
  confirmar_recuperar: { rotulo: 'Confirmar e recuperar', efeito: 'Confirma a irregularidade e registra como o dinheiro volta.' },
  confirmar_sem_recuperacao: { rotulo: 'Confirmar sem recuperação', efeito: 'Confirma a irregularidade; o valor não volta (fica registrado como perda).' },
  descartar: { rotulo: 'Descartar', efeito: 'O sinal não se confirmou; o caso fecha sem efeito na nota de crédito.' },
}

export const FORMA: Record<FormaRecuperacao, string> = {
  reter_extracao: 'Reter na extração para NC',
  compensar_verba: 'Compensar em verba futura',
  cancelar_acao: 'Cancelar a ação',
}

/** Dias à frente que contam como "vence em breve" (+10 no score) [proposta]. */
export const DIAS_PRAZO_CURTO = 7
/** Início da contagem de valor evitado e das recusas do score do vendedor. */
export const DESDE_AUDITORIA = '2025-01-01'

/* ------------------------------------------------------------ casos */

export interface Sinal { sinal: string; pontos: number; texto: string }

export interface AnomaliaLinha {
  id: number; codigo: string; tipo: TipoAnomalia; cliente_id: number; cliente_codigo: string; cliente: string
  cidade: string; uf: string; classe_risco: number; regiao_id: number; regiao: string; vendedor_id: number | null
  vendedor: string | null; acao_id: number | null; acao_codigo: string | null; tipo_verba: string | null
  id_operacoes: string | null; acao_valor: number | null; claim_id: number | null; claim_codigo: string | null
  maquina_id: number | null; maquina_codigo: string | null
  valor_em_risco: number; score: number; sinais: Sinal[]; faixa: Faixa; status: StatusAnomalia; aberto: boolean
  prazo: string | null; dias_para_prazo: number | null; detectada_em: string; decidida_em: string | null
  decidida_por: string | null; decidida_papel: string | null; decisao: Decisao | null; motivo: string | null
  forma_recuperacao: FormaRecuperacao | null; valor_recuperado: number; valor_evitado: number; exige_diretoria: boolean
  em_extracao: boolean; confirmacao_status: 'pendente' | 'confirmada' | 'devolvida' | null; proposta_decisao: Decisao | null
  proposta_motivo: string | null; proposta_forma: FormaRecuperacao | null; proposta_valor: number | null
  proposta_por: string | null; proposta_em: string | null; respondida_por: string | null; respondida_em: string | null
  resposta_motivo: string | null
}

export function aguardaDiretoria(a: AnomaliaLinha): boolean {
  return a.aberto && a.confirmacao_status === 'pendente'
}

/** Situação para a tela: o status do caso, ou com quem está a decisão quando ainda está aberto. */
export function situacao(a: AnomaliaLinha): { rotulo: string; tom: Tom } {
  if (aguardaDiretoria(a)) return { rotulo: 'Aguardando Diretoria', tom: 'info' }
  if (a.aberto) return { rotulo: a.status === 'em_analise' ? 'Em análise · aguardando Controller' : 'Aguardando Controller', tom: a.status === 'em_analise' ? 'info' : 'atencao' }
  return STATUS[a.status]
}

export function useAnomalias() {
  return useConsulta(['f6-anomalias'], async () =>
    exigir<AnomaliaLinha[]>(await supabase.from('v_f6_anomalia').select('*').order('score', { ascending: false }).order('valor_em_risco', { ascending: false })))
}

/** Valor retido por ação (evidência suspeita, até a decisão do Controller): código da ação → valor. */
export function useRetidoPorAcao() {
  return useConsulta(['f6-retido-por-acao'], async () => {
    const linhas = exigir<{ acao_codigo: string; valor_retido: number }[]>(await supabase.from('v_f5_evidencia')
      .select('acao_codigo, valor_retido').gt('valor_retido', 0))
    return linhas.reduce<Record<string, number>>((acc, l) => ({ ...acc, [l.acao_codigo]: (acc[l.acao_codigo] ?? 0) + Number(l.valor_retido) }), {})
  })
}

export function useAnomalia(codigo: string | null) {
  return useConsulta(['f6-anomalia', codigo], async () =>
    exigir<AnomaliaLinha | null>(await supabase.from('v_f6_anomalia').select('*').eq('codigo', codigo as string).maybeSingle()), Boolean(codigo))
}

/** Código do caso a partir do parâmetro da rota: aceita "ANM-0001", "anm-0001" ou o número. */
export function codigoDoParametro(id: string | undefined): string | null {
  if (!id) return null
  const t = id.trim().toUpperCase()
  if (/^ANM-\d{4}$/.test(t)) return t
  if (/^\d{1,4}$/.test(t)) return `ANM-${t.padStart(4, '0')}`
  return null
}

export interface EventoCaso { quando: string; texto: string; ator: string | null; papel: string | null; fonte: string }

export function useEventosAnomalia(codigo: string | null) {
  return useConsulta(['f6-anomalia-eventos', codigo], () => rpc<EventoCaso>('fn_f6_anomalia_eventos', { p_codigo: codigo }), Boolean(codigo))
}

export interface ScoreVendedor {
  vendedor_id: number; vendedor: string; regiao: string; recusas: number; v1: number; casos: number; v2: number
  verba: number; margem_incremental: number; v3: number; score: number
}

export function useScoreVendedores() {
  return useConsulta(['f6-score-vendedores'], () => rpc<ScoreVendedor>('fn_f6_score_vendedores', { p_inicio: PERIODO_INICIO, p_fim: PERIODO_FIM }))
}

/* ------------------------------------------------------------ evidências do tipo */

/** Sinal de geotag do caso (v_p1_geotag_sinal; a view volta vazia para Vendedor e Parceiro). */
export interface GeotagCaso {
  evidencia_id: number; acao_codigo: string; valor: number; cliente: string; cidade_loja: string; cidade_foto: string | null
  data_foto: string | null; latitude: number | null; longitude: number | null; loja_latitude: number | null; loja_longitude: number | null
  distancia_km: number | null; inicio: string; fim: string; evidencia_status: string; valor_retido: number
  longe: boolean; fora_janela: boolean; motivo: string | null
}

export function useGeotagCaso(a: AnomaliaLinha | undefined) {
  const ativo = Boolean(a?.acao_codigo) && (a?.tipo === 'geotag_distante' || a?.tipo === 'evidencia_repetida' || a?.tipo === 'evidencia_invalida')
  return useConsulta(['f6-geotag-caso', a?.acao_codigo], async () => exigir<GeotagCaso[]>(await supabase.from('v_p1_geotag_sinal')
    .select('evidencia_id, acao_codigo, valor, cliente, cidade_loja, cidade_foto, data_foto, latitude, longitude, loja_latitude, loja_longitude, distancia_km, inicio, fim, evidencia_status, valor_retido, longe, fora_janela, motivo')
    .eq('acao_codigo', a?.acao_codigo as string).order('distancia_km', { ascending: false, nullsFirst: false }).limit(1)), ativo)
}

/** Evidência do caso (suspeita ou recusada) na Central de Evidências, para reaproveitar a comparação de fotos. */
export function useEvidenciaDoCaso(a: AnomaliaLinha | undefined) {
  const ativo = Boolean(a?.acao_id) && (a?.tipo === 'evidencia_repetida' || a?.tipo === 'evidencia_invalida' || a?.tipo === 'geotag_distante')
  return useConsulta(['f6-evidencia-caso', a?.acao_id], async () => {
    const linhas = exigir<{ id: number; status: string; gemea_id: number | null }[]>(await supabase.from('v_f5_evidencia')
      .select('id, status, gemea_id').eq('acao_id', a?.acao_id as number).order('id'))
    const alvo = linhas.find((l) => l.gemea_id !== null) ?? linhas.find((l) => l.status === 'suspeita' || l.status === 'recusada') ?? linhas[0]
    return alvo?.id ?? null
  }, ativo)
}

export interface QuedaApuracao {
  apuracao: { litros_realizados: number; faturamento: number; atingimento: number; taxa_efetiva: number; valor_verba: number; apurada_em: string } | null
  /** Litros do mês seguinte ao fim da ação e do mesmo mês do ano anterior. */
  mes: string | null; litros_mes: number; litros_ano_anterior: number
  extracao: { codigo: string; data_corte: string; situacao: string } | null
  fim: string | null
}

function mesSeguinte(iso: string): string {
  const d = new Date(`${iso.slice(0, 7)}-01T12:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return d.toISOString().slice(0, 10)
}

async function litrosDoMes(clienteId: number, mes: string): Promise<number> {
  const linhas = exigir<{ litros: number }[]>(await supabase.from('venda_mensal').select('litros').eq('cliente_id', clienteId).eq('mes', mes))
  return linhas.reduce((s, l) => s + Number(l.litros), 0)
}

export function useQuedaApuracao(a: AnomaliaLinha | undefined) {
  const ativo = a?.tipo === 'queda_apos_apuracao' && Boolean(a?.acao_id)
  return useConsulta(['f6-queda', a?.id], async (): Promise<QuedaApuracao> => {
    const acao = exigir<{ verba_id: number | null; fim: string } | null>(await supabase.from('acao').select('verba_id, fim').eq('id', a?.acao_id as number).maybeSingle())
    const verba = acao?.verba_id ? exigir<{ apuracao_id: number | null } | null>(await supabase.from('verba').select('apuracao_id').eq('id', acao.verba_id).maybeSingle()) : null
    const mes = acao ? mesSeguinte(acao.fim) : null
    const anoAnterior = mes ? `${Number(mes.slice(0, 4)) - 1}${mes.slice(4)}` : null
    const [ap, item, lm, la] = await Promise.all([
      verba?.apuracao_id ? supabase.from('apuracao').select('litros_realizados, faturamento, atingimento, taxa_efetiva, valor_verba, apurada_em').eq('id', verba.apuracao_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from('extracao_item').select('situacao, extracao:extracao_id(codigo, data_corte)').eq('acao_id', a?.acao_id as number).order('id', { ascending: false }).limit(1).maybeSingle(),
      mes ? litrosDoMes(a?.cliente_id as number, mes) : Promise.resolve(0),
      anoAnterior ? litrosDoMes(a?.cliente_id as number, anoAnterior) : Promise.resolve(0),
    ])
    const it = exigir<{ situacao: string; extracao: { codigo: string; data_corte: string } | null } | null>(item)
    return {
      apuracao: exigir(ap), mes, litros_mes: lm, litros_ano_anterior: la, fim: acao?.fim ?? null,
      extracao: it?.extracao ? { codigo: it.extracao.codigo, data_corte: it.extracao.data_corte, situacao: it.situacao } : null,
    }
  }, ativo)
}

export interface PrebateCaso {
  adiantado: number; meta_litros: number; realizado_litros: number; atingimento: number; ganho: number; saldo_devolver: number
  status: string; inicio: string; fim: string; clawback_aberto_em: string | null; valor_devolvido: number
  marcado_em: string | null; marcado_por: string | null
}

export function usePrebateCaso(a: AnomaliaLinha | undefined) {
  const ativo = a?.tipo === 'prebate_sem_devolucao' && Boolean(a?.acao_id)
  return useConsulta(['f6-prebate', a?.acao_id], async () => exigir<PrebateCaso | null>(await supabase.from('prebate')
    .select('adiantado, meta_litros, realizado_litros, atingimento, ganho, saldo_devolver, status, inicio, fim, clawback_aberto_em, valor_devolvido, marcado_em, marcado_por')
    .eq('acao_id', a?.acao_id as number).maybeSingle()), ativo)
}

export interface MesMaquina { mes: string; litros_base_comprados: number | null; litros_tingidos: number; valor_pago_industria: number }

export function useBaseParalela(a: AnomaliaLinha | undefined, desde: string) {
  const ativo = a?.tipo === 'base_paralela' && Boolean(a?.maquina_id)
  return useConsulta(['f6-base-paralela', a?.maquina_id, desde], async () => exigir<MesMaquina[]>(await supabase.from('maquina_mes')
    .select('mes, litros_base_comprados, litros_tingidos, valor_pago_industria').eq('maquina_id', a?.maquina_id as number).gte('mes', desde).order('mes')), ativo)
}

/* ------------------------------------------------------------ decisão */

export function useDecidirAnomalia() {
  return useMutacaoInvalida(async (d: { codigo: string; decisao: Decisao; motivo: string; forma?: FormaRecuperacao; valor?: number }) => {
    const { data, error } = await supabase.rpc('fn_f6_decidir_anomalia', {
      p_codigo: d.codigo, p_decisao: d.decisao, p_motivo: d.motivo, p_forma: d.forma ?? null, p_valor: d.valor ?? null,
    })
    if (error) throw new Error(error.message)
    return data as string
  })
}

export function useConfirmarAnomalia() {
  return useMutacaoInvalida(async (d: { codigo: string; confirmar: boolean; motivo?: string }) => {
    const { data, error } = await supabase.rpc('fn_f6_confirmar_anomalia', { p_codigo: d.codigo, p_confirmar: d.confirmar, p_motivo: d.motivo ?? null })
    if (error) throw new Error(error.message)
    return data as string
  })
}

/* ------------------------------------------------------------ trilha */

export interface TrilhaLinha {
  id: number; ocorrido_em: string; dia: string; ator: string; papel: string; entidade: string; entidade_id: number | null
  codigo: string | null; cliente_id: number | null; evento: string; valor: number | null
  antes: Record<string, unknown> | null; depois: Record<string, unknown> | null; motivo: string | null
  origem: 'seed' | 'demo' | 'sistema'
}

export interface FiltrosTrilha {
  de: string | null; ate: string | null; ator: string | null; papel: string | null; entidade: string | null
  evento: string | null; codigo: string | null; origem: string | null
}

export const POR_PAGINA_TRILHA = 25

export const ROTULO_ENTIDADE: Record<string, string> = {
  acao: 'Ação', anomalia: 'Caso de auditoria', claim: 'Claim', evidencia: 'Evidência', jbp: 'JBP', trilha: 'Trilha',
}

export const ROTULO_EVENTO: Record<string, string> = {
  acao_criada: 'Ação criada', aprovacao_aprovado: 'Aprovação', extraida: 'Extraída para NC', nc_emitida: 'NC emitida',
  anomalia_detectada: 'Caso aberto', anomalia_confirmada: 'Caso confirmado', anomalia_recuperada: 'Caso confirmado com recuperação',
  anomalia_descartada: 'Caso descartado', anomalia_enviada_diretoria: 'Decisão enviada à Diretoria',
  anomalia_devolvida_controller: 'Decisão devolvida ao Controller', claim_aberto: 'Claim aberto', claim_validado: 'Claim validado',
  evidencia_ajuste: 'Evidência devolvida para ajuste', evidencia_recusada: 'Evidência recusada', evidencia_validada: 'Evidência aceita',
  jbp_aceito: 'JBP aceito', jbp_aprovacao_aprovado: 'Aprovação de JBP', trilha_exportada: 'Trilha exportada',
}

export const ROTULO_ORIGEM: Record<string, string> = { seed: 'Histórico', demo: 'Demonstração', sistema: 'Sistema' }

function aplicarFiltros<Q extends { gte: (c: string, v: string) => Q; lte: (c: string, v: string) => Q; ilike: (c: string, v: string) => Q; eq: (c: string, v: string) => Q }>(q: Q, f: FiltrosTrilha): Q {
  let r = q
  if (f.de) r = r.gte('dia', f.de)
  if (f.ate) r = r.lte('dia', f.ate)
  if (f.ator?.trim()) r = r.ilike('ator', `%${f.ator.trim()}%`)
  if (f.codigo?.trim()) r = r.ilike('codigo', `%${f.codigo.trim()}%`)
  if (f.papel) r = r.eq('papel', f.papel)
  if (f.entidade) r = r.eq('entidade', f.entidade)
  if (f.evento) r = r.eq('evento', f.evento)
  if (f.origem) r = r.eq('origem', f.origem)
  return r
}

/** Página da trilha, filtrada (por dia local, como a exportação) e paginada no servidor (o total vem do banco). */
export function useTrilha(f: FiltrosTrilha, pagina: number) {
  const { perfil } = useSessao()
  return useQuery({
    queryKey: [perfil?.userId, 'f6-trilha', f, pagina],
    enabled: Boolean(perfil),
    placeholderData: (anterior) => anterior,
    queryFn: async () => {
      const de = pagina * POR_PAGINA_TRILHA
      const q = aplicarFiltros(supabase.from('v_f6_trilha').select('*', { count: 'exact' }), f)
      const { data, error, count } = await q.order('ocorrido_em', { ascending: false }).order('id', { ascending: false }).range(de, de + POR_PAGINA_TRILHA - 1)
      if (error) throw new Error(error.message)
      return { linhas: (data ?? []) as TrilhaLinha[], total: count ?? 0 }
    },
  })
}

export function useOpcoesTrilha() {
  return useConsulta(['f6-trilha-opcoes'], async () => exigir<{ campo: string; valor: string }[]>(await supabase.from('v_f6_trilha_opcoes').select('*')))
}

/** CSV da trilha com o filtro da tela; a exportação fica registrada na própria trilha. */
export function useExportarTrilha() {
  return useMutacaoInvalida(async (f: FiltrosTrilha) => {
    // o banco filtra por dia local, como a tela
    const { data, error } = await supabase.rpc('fn_f6_exportar_trilha', {
      p_de: f.de, p_ate: f.ate, p_ator: f.ator, p_papel: f.papel, p_entidade: f.entidade, p_evento: f.evento,
      p_codigo: f.codigo, p_origem: f.origem,
    })
    if (error) throw new Error(error.message)
    return data as string
  }, ['f6-trilha']) // a exportação só acrescenta uma linha na trilha
}
