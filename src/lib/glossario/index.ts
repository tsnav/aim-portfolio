/**
 * Glossário das dicas ao passar o mouse. Chave = rótulo como aparece na tela; quando o mesmo rótulo
 * muda de sentido conforme a tela, a chave leva o contexto antes: "contexto|Rótulo". A busca tenta
 * primeiro com o contexto e depois sem ele. Textos escritos pelos especialistas a partir do cálculo real.
 *
 * Inglês: cada arquivo tem um par em `en/`, com a mesma chave em português e o valor
 * [rótulo em inglês, texto em inglês]. Na versão em inglês, o verbete é achado tanto pela chave em
 * português (chamadas diretas de `explicar`) quanto pelo rótulo em inglês (o texto que a tela mostra).
 */
import { EN } from '@/lib/idioma'
import { INICIO } from './inicio'
import { CAMPANHAS } from './campanhas'
import { ACOES } from './acoes'
import { CLAIMS } from './claims'
import { GTN } from './gtn'
import { POLITICA } from './politica'
import { MAQUINAS } from './maquinas'
import { AUDITORIA } from './auditoria'
import { PARCEIRO } from './parceiro'
import { INICIO_EN } from './en/inicio'
import { CAMPANHAS_EN } from './en/campanhas'
import { ACOES_EN } from './en/acoes'
import { CLAIMS_EN } from './en/claims'
import { GTN_EN } from './en/gtn'
import { POLITICA_EN } from './en/politica'
import { MAQUINAS_EN } from './en/maquinas'
import { AUDITORIA_EN } from './en/auditoria'
import { PARCEIRO_EN } from './en/parceiro'

/** Verbete em inglês: [rótulo como aparece na tela em inglês, explicação em inglês]. */
export type VerbeteEn = readonly [string, string]

const SEPARADOR = '|'

function normalizar(termo: string): string {
  return termo.replace(/\s+/g, ' ').trim().replace(/:$/, '').toLocaleLowerCase()
}

function separar(chave: string): [string | undefined, string] {
  if (!chave.includes(SEPARADOR)) return [undefined, chave]
  const [ctx, rotulo] = chave.split(SEPARADOR)
  return [ctx, rotulo]
}

function chaveDe(ctx: string | undefined, rotulo: string): string {
  return ctx ? `${ctx}${SEPARADOR}${normalizar(rotulo)}` : normalizar(rotulo)
}

function indexar(...fontes: Record<string, string>[]): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const fonte of fontes) {
    for (const [chave, texto] of Object.entries(fonte)) {
      const [ctx, rotulo] = separar(chave)
      mapa.set(chaveDe(ctx, rotulo), texto)
    }
  }
  return mapa
}

function indexarEn(...fontes: Record<string, VerbeteEn>[]): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const fonte of fontes) {
    for (const [chave, [rotuloEn, texto]] of Object.entries(fonte)) {
      const [ctx, rotulo] = separar(chave)
      mapa.set(chaveDe(ctx, rotulo), texto)
      mapa.set(chaveDe(ctx, rotuloEn), texto)
    }
  }
  return mapa
}

// cada área tem seu arquivo e suas chaves com contexto próprio; o Início traz os termos gerais (Ingênuo, MM3, prazo...)
const GLOSSARIO = EN
  ? indexarEn(INICIO_EN, CAMPANHAS_EN, ACOES_EN, CLAIMS_EN, GTN_EN, POLITICA_EN, MAQUINAS_EN, AUDITORIA_EN, PARCEIRO_EN)
  : indexar(INICIO, CAMPANHAS, ACOES, CLAIMS, GTN, POLITICA, MAQUINAS, AUDITORIA, PARCEIRO)

/** Explicação do termo no contexto dado; sem entrada no contexto, usa a geral; sem nenhuma, undefined. */
export function explicar(termo: string, contexto?: string): string | undefined {
  const chave = normalizar(termo)
  return (contexto && GLOSSARIO.get(`${contexto}${SEPARADOR}${chave}`)) || GLOSSARIO.get(chave)
}
