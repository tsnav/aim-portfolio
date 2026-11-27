/**
 * Escritas da demo (funções do banco que gravam). No site estático não há banco: só as decisões do tour
 * têm o "depois" gravado; as demais respondem com um aviso. O id da escrita ignora textos livres (motivo),
 * para que a decisão do visitante encontre o estado gravado qualquer que seja o motivo digitado.
 */

import { tr } from './idioma'

type Args = Record<string, unknown>

/** Funções de escrita que têm estado gravado, e como cada uma vira um id. */
export const ESCRITAS_GRAVADAS: Record<string, (a: Args) => string> = {
  fn_f4_decidir: (a) => `fn_f4_decidir:${a.p_codigo}:${a.p_decisao}`,
  fn_f5_decidir_evidencia: (a) => `fn_f5_decidir_evidencia:${a.p_id}:${a.p_decisao}`,
  fn_p1_marcar_clawback: (a) => `fn_p1_marcar_clawback:${a.p_codigo}:${a.p_marcacao}`,
  fn_f6_decidir_anomalia: (a) => `fn_f6_decidir_anomalia:${a.p_codigo}:${a.p_decisao}`,
}

/** Volta a demo ao estado inicial. */
export const RESETAR = 'fn_f4_resetar_demo'

/** Demais funções que gravam no banco (no site estático respondem com aviso, sem mudar nada). */
export const ESCRITAS_SEM_ESTADO = new Set([
  'fn_f4_enviar_acao', 'fn_f5_abrir_solicitacao', 'fn_f5_anexar_solicitacao', 'fn_f5_decidir_excecao', 'fn_f5_solicitar_excecao',
  'fn_f6_arquivar_cenario', 'fn_f6_compartilhar_cenario', 'fn_f6_confirmar_anomalia', 'fn_f6_duplicar_cenario', 'fn_f6_salvar_cenario',
  'fn_p1_criar_campanha', 'fn_p1_decidir_campanha', 'fn_p1_enviar_campanha', 'fn_p1_enviar_evidencia', 'fn_p1_informar_id_campanha',
])

export const AVISO_SEM_ESTADO = tr(
  'Nesta versão de demonstração, só as decisões do tour são simuladas; esta ação não altera os dados.',
  'In this demo version, only the tour decisions are simulated; this action does not change the data.',
)

export function idDaEscrita(funcao: string, args: unknown): string | null {
  const f = ESCRITAS_GRAVADAS[funcao]
  return f ? f((args ?? {}) as Args) : null
}
