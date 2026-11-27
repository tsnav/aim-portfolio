/**
 * Fila da Central de Pendências por perfil (versão de portfólio: Diretoria, Vendedor e Controller):
 * aprovações, campanhas e evidências (alertas vêm de alertas.ts).
 */
import { supabase, exigir } from '@/lib/supabase'
import { usePerfil } from '@/lib/sessao'
import { criaCampanha } from '@/lib/perfis'
import { useConsulta, type AcaoLinha, type PendenciaAprovacao } from './consulta'
import { useAlertas } from './alertas'
import type { AprovacaoCampanha, CampanhaP1 } from '@/telas/verbas/campanhaDados'

export interface EvidenciaFila {
  id: number; item: string; status: string; enviado_por: 'C' | 'V' | 'S'; enviada_em: string | null
  nota_conformidade: number | null; valor_retido: number; cidade_foto: string | null; data_foto: string | null
  acao: { codigo: string; tipo_verba: string; valor: number; status: string; cliente: { nome_fantasia: string; codigo: string } | null } | null
}

/** Ação do próprio vendedor na fila; quando voltou para ajuste, traz quem devolveu, quando e o motivo (public.aprovacao, status 'devolvido'). */
export type AcaoFila = AcaoLinha & { devolvida_em?: string | null; devolvida_por?: string | null; motivo_devolucao?: string | null }

interface Devolucao { acao_id: number; papel: string; decidido_em: string | null; motivo: string | null; ordem: number }

/** Junta a última devolução de cada rascunho (a decisão grava status, data e motivo na etapa que devolveu). */
async function comDevolucao(acoes: AcaoLinha[]): Promise<AcaoFila[]> {
  const ids = acoes.filter((a) => a.status === 'rascunho').map((a) => a.id)
  if (ids.length === 0) return acoes
  const devs = exigir<Devolucao[]>(await supabase.from('aprovacao').select('acao_id, papel, decidido_em, motivo, ordem')
    .eq('status', 'devolvido').in('acao_id', ids).order('ordem', { ascending: false }))
  return acoes.map((a) => {
    const d = devs.find((x) => x.acao_id === a.id)
    return d ? { ...a, devolvida_em: d.decidido_em, devolvida_por: d.papel, motivo_devolucao: d.motivo } : a
  })
}

/** Papéis que aprovam campanha (aprovação em paralelo da P1). */
const APROVA_CAMPANHA = ['trade', 'rgm', 'pricing', 'controller', 'diretoria']
/** Quem valida evidência de cada tipo (o primeiro aprovador do tipo; Rebate e sistema não entram). */
const VALIDADOR: Record<string, string[]> = {
  trade: ['COOP'], gerente: ['DISPLAY', 'LISTING', 'NSO', 'MARKDOWN', 'PROMO_ALLOWANCE'], rgm: ['DATA_SUBSCRIPTION'],
}

export function usePendenciasPerfil() {
  const perfil = usePerfil()
  const papel = perfil.papel
  const aprovacoes = useConsulta(['fila-aprovacoes', papel], async (): Promise<(PendenciaAprovacao | AcaoFila)[]> => {
    if (papel === 'vendedor') {
      // o vendedor acompanha as próprias ações que esperam alguém ou voltaram para ajuste
      return comDevolucao(exigir<AcaoLinha[]>(await supabase.from('v_f4_acao').select('*').in('status', ['em_aprovacao', 'rascunho']).order('etapa_prazo')))
    }
    return exigir<PendenciaAprovacao[]>(await supabase.from('v_pendencias_aprovacao').select('*').eq('papel', papel).order('prazo'))
  })
  const evidencias = useConsulta(['fila-evidencias', papel], async (): Promise<EvidenciaFila[]> => {
    const sel = 'id, item, status, enviado_por, enviada_em, nota_conformidade, valor_retido, cidade_foto, data_foto, acao:acao_id!inner(codigo, tipo_verba, valor, status, cliente:cliente_id(nome_fantasia, codigo))'
    if (papel === 'vendedor') {
      // evidências que o cliente ainda precisa mandar (para o vendedor cobrar)
      return exigir<EvidenciaFila[]>(await supabase.from('evidencia').select(sel).eq('status', 'pendente').eq('enviado_por', 'C')
        .in('acao.status', ['aguardando_evidencia', 'aprovada', 'em_aprovacao']))
    }
    if (papel === 'diretoria' || papel === 'controller' || papel === 'gerente_senior') {
      return exigir<EvidenciaFila[]>(await supabase.from('evidencia').select(sel).eq('status', 'suspeita'))
    }
    const tipos = VALIDADOR[papel]
    if (!tipos) return []
    return exigir<EvidenciaFila[]>(await supabase.from('evidencia').select(sel).in('status', ['enviada', 'suspeita'])
      .in('acao.tipo_verba', tipos).order('enviada_em').limit(50))
  })
  const campanhas = useConsulta(['fila-campanhas', papel, perfil.nome], async (): Promise<(AprovacaoCampanha | CampanhaP1)[]> => {
    const decidir = APROVA_CAMPANHA.includes(papel)
      ? exigir<AprovacaoCampanha[]>(await supabase.from('v_p1_campanha_aprovacao').select('*').eq('pode_decidir', true).order('prazo'))
      : []
    // quem cria (Trade ou RGM) acompanha as próprias campanhas ainda não publicadas (rascunho, em aprovação, reprovada)
    const minhas = criaCampanha(papel)
      ? exigir<CampanhaP1[]>(await supabase.from('v_p1_campanha').select('*').eq('criada_por', perfil.nome)
        .in('status', ['rascunho', 'em_aprovacao', 'reprovada']).order('inicio'))
      : []
    return [...decidir, ...minhas]
  })
  const alertas = useAlertas()
  const total = (aprovacoes.data?.length ?? 0) + (evidencias.data?.length ?? 0) + (alertas.data?.length ?? 0) + (campanhas.data?.length ?? 0)
  return { aprovacoes, evidencias, campanhas, alertas, total,
    temCampanhas: APROVA_CAMPANHA.includes(papel) || criaCampanha(papel),
    carregando: aprovacoes.isLoading || alertas.isLoading || campanhas.isLoading }
}
