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
import { tr } from '@/lib/idioma'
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
  {
    tipo: 'geotag_distante', rotulo: tr('Foto longe da loja', 'Photo taken far from the store'),
    regra: tr('A geotag da foto de evidência fica a mais de 5 km da loja ou a data da foto cai fora da janela da ação.',
      "The geotag of the proof-of-execution photo is more than 5 km from the store, or the photo date falls outside the action window."),
  },
  {
    tipo: 'evidencia_repetida', rotulo: tr('Evidência repetida', 'Duplicate photo'),
    regra: tr('Imagem igual à de outra ação, com nota de conformidade abaixo de 50.', 'Same image as another action, with a compliance score below 50.'),
  },
  {
    tipo: 'queda_apos_apuracao', rotulo: tr('Queda após apuração', 'Drop after settlement'),
    regra: tr('Os litros do mês seguinte à apuração ficam mais de 10% abaixo do mesmo mês do ano anterior.',
      'Liters in the month after settlement are more than 10% below the same month of the prior year.'),
  },
  {
    tipo: 'prebate_sem_devolucao', rotulo: tr('Prebate sem devolução', 'Prebate not repaid'),
    regra: tr('Clawback com saldo a devolver há mais de 60 dias, sem marcação de devolvido.',
      'Clawback with a balance to recover for more than 60 days, not marked as repaid.'),
  },
  {
    tipo: 'base_paralela', rotulo: tr('Base paralela', 'Parallel tint base'),
    regra: tr('Compra de base ÷ uso da máquina abaixo de 0,90 por 2 meses seguidos.', 'Base purchases ÷ machine usage below 0.90 for 2 months in a row.'),
  },
  {
    tipo: 'evidencia_invalida', rotulo: tr('Evidência inválida', 'Invalid evidence'),
    regra: tr('Recusa por evidência inválida ou fraude na Central de Evidências (casos confirmados).',
      'Rejection for invalid evidence or fraud in the Evidence center (confirmed cases).'),
  },
]
export const ROTULO_TIPO = Object.fromEntries(TIPOS.map((t) => [t.tipo, t.rotulo])) as Record<TipoAnomalia, string>

export const STATUS: Record<StatusAnomalia, { rotulo: string; tom: Tom }> = {
  aberta: { rotulo: tr('Aberto', 'Open'), tom: 'atencao' },
  em_analise: { rotulo: tr('Em análise', 'Under review'), tom: 'info' },
  confirmada: { rotulo: tr('Confirmado', 'Confirmed'), tom: 'critico' },
  descartada: { rotulo: tr('Descartado', 'Dismissed'), tom: 'neutro' },
  recuperada: { rotulo: tr('Recuperado', 'Recovered'), tom: 'ok' },
  recuperada_parcial: { rotulo: tr('Recuperado em parte', 'Partially recovered'), tom: 'ok' },
}

/** `chave`: rótulo em português, para montar a chave do glossário ("Faixa Alto", "Score Alto"). */
export const FAIXA: Record<Faixa, { rotulo: string; chave: string; tom: Tom; texto: string }> = {
  alto: { rotulo: tr('Alto', 'High'), chave: 'Alto', tom: 'critico', texto: tr('abre caso', 'opens a case') },
  medio: { rotulo: tr('Médio', 'Medium'), chave: 'Médio', tom: 'atencao', texto: tr('fila de revisão', 'review queue') },
  baixo: { rotulo: tr('Baixo', 'Low'), chave: 'Baixo', tom: 'neutro', texto: tr('só registro', 'logged only') },
}

/** Faixas do score [proposta]: ≥ 60 Alto; 30 a 59 Médio; < 30 Baixo. */
export const CORTE_ALTO = 60
export const CORTE_MEDIO = 30
export function faixaDoScore(score: number): Faixa {
  return score >= CORTE_ALTO ? 'alto' : score >= CORTE_MEDIO ? 'medio' : 'baixo'
}

export const DECISAO: Record<Decisao, { rotulo: string; efeito: string }> = {
  confirmar_recuperar: {
    rotulo: tr('Confirmar e recuperar', 'Confirm and recover'),
    efeito: tr('Confirma a irregularidade e registra como o dinheiro volta.', 'Confirms the irregularity and records how the money comes back.'),
  },
  confirmar_sem_recuperacao: {
    rotulo: tr('Confirmar sem recuperação', 'Confirm without recovery'),
    efeito: tr('Confirma a irregularidade; o valor não volta (fica registrado como perda).', 'Confirms the irregularity; the amount does not come back (it is recorded as a loss).'),
  },
  descartar: {
    rotulo: tr('Descartar', 'Dismiss'),
    efeito: tr('O sinal não se confirmou; o caso fecha sem efeito na nota de crédito.', 'The signal was not confirmed; the case closes with no effect on the credit note.'),
  },
}

export const FORMA: Record<FormaRecuperacao, string> = {
  reter_extracao: tr('Reter na extração para NC', 'Hold in the credit note extraction'),
  compensar_verba: tr('Compensar em verba futura', 'Offset against a future allowance'),
  cancelar_acao: tr('Cancelar a ação', 'Cancel the action'),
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
  if (aguardaDiretoria(a)) return { rotulo: tr('Aguardando Diretoria', 'Awaiting Leadership'), tom: 'info' }
  if (a.aberto) {
    return a.status === 'em_analise'
      ? { rotulo: tr('Em análise · aguardando Controller', 'Under review · awaiting Controller'), tom: 'info' }
      : { rotulo: tr('Aguardando Controller', 'Awaiting Controller'), tom: 'atencao' }
  }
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
  acao: tr('Ação', 'Action'), anomalia: tr('Caso de auditoria', 'Audit case'), claim: 'Claim',
  evidencia: tr('Evidência', 'Evidence'), jbp: 'JBP', trilha: tr('Trilha', 'Trail'),
}

export const ROTULO_EVENTO: Record<string, string> = {
  acao_criada: tr('Ação criada', 'Action created'), aprovacao_aprovado: tr('Aprovação', 'Approval'),
  extraida: tr('Extraída para NC', 'Extracted for credit note'), nc_emitida: tr('NC emitida', 'Credit note issued'),
  anomalia_detectada: tr('Caso aberto', 'Case opened'), anomalia_confirmada: tr('Caso confirmado', 'Case confirmed'),
  anomalia_recuperada: tr('Caso confirmado com recuperação', 'Case confirmed with recovery'),
  anomalia_descartada: tr('Caso descartado', 'Case dismissed'), anomalia_enviada_diretoria: tr('Decisão enviada à Diretoria', 'Decision sent to Leadership'),
  anomalia_devolvida_controller: tr('Decisão devolvida ao Controller', 'Decision sent back to the Controller'),
  claim_aberto: tr('Claim aberto', 'Claim opened'), claim_validado: tr('Claim validado', 'Claim validated'),
  evidencia_ajuste: tr('Evidência devolvida para ajuste', 'Evidence sent back for revision'), evidencia_recusada: tr('Evidência recusada', 'Evidence rejected'),
  evidencia_validada: tr('Evidência aceita', 'Evidence accepted'),
  jbp_aceito: tr('JBP aceito', 'JBP accepted'), jbp_aprovacao_aprovado: tr('Aprovação de JBP', 'JBP approval'), trilha_exportada: tr('Trilha exportada', 'Trail exported'),
}

export const ROTULO_ORIGEM: Record<string, string> = { seed: tr('Histórico', 'Historical'), demo: tr('Demonstração', 'Demo'), sistema: tr('Sistema', 'System') }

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
