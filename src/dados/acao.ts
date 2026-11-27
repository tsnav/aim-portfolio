/** Detalhe de uma ação: etapas, evidências, extração e nota de crédito, extrato e ROI; e a decisão de aprovação. */
import { supabase, exigir } from '@/lib/supabase'
import { tr } from '@/lib/idioma'
import type { Previsao } from '@/telas/verbas/PrevisaoRoi'
import { useConsulta, useMutacaoInvalida, type AcaoLinha } from './consulta'

/** Ação no saldo do contrato sem linha de produto (família nula): fachada, mídia local, evento na loja. */
export const ROTULO_LOJA_TODA = tr('Loja toda (institucional)', 'Whole store (institutional)')

export interface Etapa {
  id: number; ordem: number; papel: string; aprovador: string | null; status: string
  prazo: string | null; decidido_em: string | null; motivo: string | null
}
export interface Evidencia {
  id: number; item: string; enviado_por: 'C' | 'V' | 'S'; status: string; arquivo_path: string | null
  hash_imagem: string | null; cidade_foto: string | null; data_foto: string | null; nota_conformidade: number | null
  valor_retido: number; enviada_em: string | null
}
export interface Roi {
  tipo: 'previsto' | 'realizado'; baseline_l: number | null; real_l: number | null; ib_l: number; pf_l: number
  cn_l: number; ajuste_did_l: number; il_l: number; mc_litro: number; custo: number; mi_ingenua: number
  mi_liquida: number; roi_ingenuo: number; roi_liquido: number; fechado_em: string | null
}
export interface Movimento { id: number; data: string; tipo: string; valor: number; descricao: string }
/** Item da extração semanal para Operações (P1): a ação sai uma vez por extração até a NC voltar. */
export interface ItemExtracao { id: number; extracao: string; data_corte: string; valor: number; situacao: string; nc_numero: string | null; nc_emissao: string | null }
/** Nota de crédito emitida ou recusada por Operações para a ação. */
export interface NotaCredito { id: number; numero: string; emissao: string; valor: number; situacao: 'emitida' | 'recusada'; motivo: string | null; extracao: string | null }
export interface Gemea { codigo: string; cliente: string; cidade_foto: string | null; nota: number | null; status: string }

export interface DetalheAcao {
  acao: AcaoLinha
  etapas: Etapa[]
  evidencias: Evidencia[]
  rois: Roi[]
  movimentos: Movimento[]
  extracoes: ItemExtracao[]
  notas: NotaCredito[]
  gemeas: Record<number, Gemea[]>
  previsao: Previsao | null
}

export async function buscarDetalheAcao(codigo: string): Promise<DetalheAcao | null> {
  const acao = exigir<AcaoLinha | null>(await supabase.from('v_f4_acao').select('*').eq('codigo', codigo).maybeSingle())
  if (!acao) return null
  const [etapas, evidencias, rois, movimentos, extracoes, notas, previsao] = await Promise.all([
    supabase.from('aprovacao').select('id, ordem, papel, aprovador, status, prazo, decidido_em, motivo').eq('acao_id', acao.id).order('ordem'),
    supabase.from('evidencia').select('id, item, enviado_por, status, arquivo_path, hash_imagem, cidade_foto, data_foto, nota_conformidade, valor_retido, enviada_em').eq('acao_id', acao.id).order('id'),
    supabase.from('roi_acao').select('*').eq('acao_id', acao.id),
    supabase.from('movimento_verba').select('id, data, tipo, valor, descricao').eq('acao_id', acao.id).order('data'),
    supabase.from('v_f4_pagamento').select('id, extracao, data_corte, valor, situacao, nc_numero, nc_emissao').eq('item', acao.codigo).order('data_corte'),
    supabase.from('v_p1_nota_credito').select('id, numero, emissao, valor, situacao, motivo, extracao').eq('acao_id', acao.id).order('emissao'),
    supabase.from('v_f4_previsao_acao').select('*').eq('codigo', codigo).maybeSingle(),
  ])
  const evs = exigir<Evidencia[]>(evidencias)
  // evidência repetida: mesma imagem (hash) enviada em outra ação
  const gemeas: Record<number, Gemea[]> = {}
  const comHash = evs.filter((e) => e.hash_imagem)
  for (const e of comHash) {
    const r = exigir<{ status: string; nota_conformidade: number | null; cidade_foto: string | null; acao: { codigo: string; cliente: { nome_fantasia: string } | null } | null }[]>(
      await supabase.from('evidencia').select('status, nota_conformidade, cidade_foto, acao:acao_id(codigo, cliente:cliente_id(nome_fantasia))')
        .eq('hash_imagem', e.hash_imagem as string).neq('id', e.id))
    gemeas[e.id] = r.map((g) => ({ codigo: g.acao?.codigo ?? '', cliente: g.acao?.cliente?.nome_fantasia ?? '', cidade_foto: g.cidade_foto, nota: g.nota_conformidade, status: g.status }))
  }
  return {
    acao, etapas: exigir<Etapa[]>(etapas), evidencias: evs, rois: exigir<Roi[]>(rois),
    movimentos: exigir<Movimento[]>(movimentos), extracoes: exigir<ItemExtracao[]>(extracoes), notas: exigir<NotaCredito[]>(notas), gemeas,
    previsao: previsao.error ? null : (previsao.data as Previsao | null),
  }
}

/**
 * Sinal de geotag oculto (P1): para quem não é controle, a suspeita que veio só da geotag (sem foto gêmea)
 * aparece como evidência em análise, sem valor retido e sem cidade da foto.
 */
export function ocultarGeotag(d: DetalheAcao, controle: boolean): DetalheAcao {
  if (controle) return d
  return {
    ...d,
    evidencias: d.evidencias.map((e) => (e.status === 'suspeita' && (d.gemeas[e.id] ?? []).length === 0
      ? { ...e, status: 'enviada', valor_retido: 0, cidade_foto: null, data_foto: null }
      : { ...e, cidade_foto: null, data_foto: null })),
  }
}

export function useDetalheAcao(codigo: string | null | undefined) {
  return useConsulta(['acao', codigo], () => buscarDetalheAcao(codigo as string), Boolean(codigo))
}

export type Decisao = 'aprovar' | 'devolver' | 'reprovar'

export function useDecidir() {
  return useMutacaoInvalida(async ({ codigo, decisao, motivo }: { codigo: string; decisao: Decisao; motivo?: string }) => {
    const { data, error } = await supabase.rpc('fn_f4_decidir', { p_codigo: codigo, p_decisao: decisao, p_motivo: motivo ?? null })
    if (error) throw new Error(error.message)
    return data as string
  })
}

export const STATUS_ACAO: Record<string, { rotulo: string; tom: 'ok' | 'atencao' | 'critico' | 'info' | 'neutro' | 'acento' }> = {
  rascunho: { rotulo: tr('Rascunho', 'Draft'), tom: 'neutro' },
  em_aprovacao: { rotulo: tr('Em aprovação', 'In approval'), tom: 'acento' },
  aprovada: { rotulo: tr('Aprovada, em execução', 'Approved, in execution'), tom: 'info' },
  bloqueada_validade: { rotulo: tr('Bloqueada por validade', 'Blocked by expiration'), tom: 'critico' },
  aguardando_evidencia: { rotulo: tr('Aguardando evidência', 'Awaiting evidence'), tom: 'atencao' },
  evidencia_em_analise: { rotulo: tr('Evidência em análise', 'Evidence under review'), tom: 'info' },
  evidencia_vencida: { rotulo: tr('Evidência vencida', 'Evidence expired'), tom: 'critico' },
  em_auditoria: { rotulo: tr('Em auditoria', 'In audit'), tom: 'critico' },
  liberada: { rotulo: tr('Liberada para extração', 'Released for extraction'), tom: 'ok' },
  extraida: { rotulo: tr('Extraída, aguardando NC', 'Extracted, awaiting credit note'), tom: 'info' },
  nc_emitida: { rotulo: tr('NC emitida', 'Credit note issued'), tom: 'ok' },
  roi_em_apuracao: { rotulo: tr('ROI em apuração', 'ROI in measurement'), tom: 'neutro' },
  roi_fechado: { rotulo: tr('ROI fechado', 'ROI closed'), tom: 'neutro' },
  reprovada: { rotulo: tr('Reprovada', 'Rejected'), tom: 'critico' },
  cancelada: { rotulo: tr('Cancelada', 'Canceled'), tom: 'neutro' },
}

export const STATUS_EVIDENCIA: Record<string, { rotulo: string; tom: 'ok' | 'atencao' | 'critico' | 'info' | 'neutro' }> = {
  pendente: { rotulo: tr('pendente', 'pending'), tom: 'atencao' },
  enviada: { rotulo: tr('enviada, em análise', 'submitted, under review'), tom: 'info' },
  validada: { rotulo: tr('validada', 'validated'), tom: 'ok' },
  ajuste: { rotulo: tr('ajuste pedido', 'revision requested'), tom: 'atencao' },
  suspeita: { rotulo: tr('suspeita', 'suspicious'), tom: 'critico' },
}

export const QUEM: Record<string, string> = { C: tr('cliente', 'customer'), V: tr('vendedor', 'sales rep'), S: tr('sistema', 'system') }
/** Caminho da ação até a nota de crédito. */
export const CAMINHO: Record<string, { rotulo: string; texto: string }> = {
  A: {
    rotulo: tr('Caminho A: campanha "bateu, levou"', 'Path A: campaign "hit it, earned it"'),
    texto: tr('Nasce liberada na apuração da campanha, que já tem o ID de Operações; vai direto para a extração.',
      'Starts released from the campaign settlement, which already has the Operations ID; it goes straight to extraction.'),
  },
  B: {
    rotulo: tr('Caminho B: saldo do contrato', 'Path B: contract balance'),
    texto: tr('Usa o saldo de marketing e imagem do contrato, sem aprovação de pagamento; herda o ID do contrato e sai depois da evidência validada.',
      "Uses the contract's marketing and visibility balance, with no payment approval; it inherits the contract ID and goes out after the proof of execution is validated."),
  },
  C: {
    rotulo: tr('Caminho C: provisão depois da aprovação', 'Path C: accrual after approval'),
    texto: tr('Aprovação por ação; depois Operações cria o agreement e informa o ID (fila "Aguardando provisão"); evidência, extração e NC.',
      'Per-action approval; then Operations creates the agreement and enters the ID ("Awaiting accrual" queue); proof of execution, extraction, and credit note.'),
  },
}
