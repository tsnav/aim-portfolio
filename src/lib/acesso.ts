/**
 * Acesso por perfil para links: uma tela não deve oferecer link para rota que o perfil não abre
 * (o clique cairia calado no Início). Mesma regra de rotas de `podeAcessar` (src/lib/perfis.ts).
 */
import { useCallback } from 'react'
import { useSessao } from './sessao'
import { podeAcessar } from './perfis'

/** Devolve uma função que diz se o perfil atual pode abrir o destino (ignora ?query e #âncora). */
export function usePodeAbrir(): (destino: string) => boolean {
  const { perfil } = useSessao()
  return useCallback((destino: string) => {
    if (!perfil) return true
    const caminho = destino.split(/[?#]/)[0] || '/'
    return podeAcessar(perfil.papel, caminho)
  }, [perfil])
}
