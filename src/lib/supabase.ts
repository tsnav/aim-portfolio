/**
 * Cliente de dados do AIM. A origem depende de VITE_MODO_DADOS (resolvida no build pelo alias @cliente-dados):
 * "ao_vivo" (padrão) e "gravar" usam o Supabase local; "estatico" usa os dados gravados em public/dados,
 * sem banco (versão publicada do portfólio).
 */
import type { PostgrestError } from '@supabase/supabase-js'
import { criarCliente } from '@cliente-dados'
import { tr } from './idioma'

export const supabase = criarCliente()

/** Cliente restrito ao schema do Portal do Cliente. */
export const portal = supabase.schema('portal')

/** Converte erro do PostgREST em mensagem legível e lança. */
export function exigir<T>(resposta: { data: unknown; error: PostgrestError | { message: string } | null }): T {
  if (resposta.error) throw new Error(resposta.error.message)
  return resposta.data as T
}

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message
  return tr('Não foi possível concluir. Tente de novo.', 'Could not complete. Try again.')
}
