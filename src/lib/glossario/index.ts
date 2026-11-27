/**
 * Glossário das dicas ao passar o mouse. Chave = rótulo como aparece na tela; quando o mesmo rótulo
 * muda de sentido conforme a tela, a chave leva o contexto antes: "contexto|Rótulo". A busca tenta
 * primeiro com o contexto e depois sem ele. Textos escritos pelos especialistas a partir do cálculo real.
 */
import { INICIO } from './inicio'
import { CAMPANHAS } from './campanhas'
import { ACOES } from './acoes'
import { CLAIMS } from './claims'
import { GTN } from './gtn'
import { POLITICA } from './politica'
import { MAQUINAS } from './maquinas'
import { AUDITORIA } from './auditoria'
import { PARCEIRO } from './parceiro'

const SEPARADOR = '|'

function normalizar(termo: string): string {
  return termo.replace(/\s+/g, ' ').trim().replace(/:$/, '').toLocaleLowerCase('pt-BR')
}

function indexar(...fontes: Record<string, string>[]): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const fonte of fontes) {
    for (const [chave, texto] of Object.entries(fonte)) {
      const [ctx, rotulo] = chave.includes(SEPARADOR) ? chave.split(SEPARADOR) : [undefined, chave]
      mapa.set(ctx ? `${ctx}${SEPARADOR}${normalizar(rotulo)}` : normalizar(rotulo), texto)
    }
  }
  return mapa
}

// cada área tem seu arquivo e suas chaves com contexto próprio; o Início traz os termos gerais (Ingênuo, MM3, prazo...)
const GLOSSARIO = indexar(INICIO, CAMPANHAS, ACOES, CLAIMS, GTN, POLITICA, MAQUINAS, AUDITORIA, PARCEIRO)

/** Explicação do termo no contexto dado; sem entrada no contexto, usa a geral; sem nenhuma, undefined. */
export function explicar(termo: string, contexto?: string): string | undefined {
  const chave = normalizar(termo)
  return (contexto && GLOSSARIO.get(`${contexto}${SEPARADOR}${chave}`)) || GLOSSARIO.get(chave)
}
