/**
 * Tradução para o inglês das frases que vêm prontas nos dados gravados (alertas, objetivos das ações,
 * motivos, tipos de verba, nomes de campanha, rótulos de etapa). Aplicada na leitura, só na versão
 * em inglês: nenhum número muda, só o texto em volta. Nomes de clientes, cidades, pessoas e produtos
 * ficam como estão, porque a empresa da demonstração é brasileira.
 *
 * Ordem: primeiro a frase exata (TEXTOS_EN); depois os modelos com lacunas (MODELOS_EN), para as
 * frases com números ou nomes dentro. Frase em português sem tradução fica em window.__AIM_FALTAS_EN,
 * e o roteiro em inglês falha se a lista não estiver vazia.
 */
import { EN } from './idioma'
import { TEXTOS_EN, MODELOS_EN } from './dadosEnDicionario'

declare global {
  interface Window { __AIM_FALTAS_EN?: string[] }
}

/** Campos que guardam nomes próprios ou códigos: nunca são traduzidos. */
const CAMPOS_FIXOS = new Set([
  'razao_social', 'nome_fantasia', 'cliente', 'grupo_economico', 'vendedor', 'cidade', 'cidade_loja', 'cidade_foto',
  'criada_por', 'ator', 'aprovador', 'familia_alvo', 'email', 'codigo', 'uf', 'modelo', 'sku',
  'produto', 'marca', 'linha', 'familia', 'usuario', 'persona', 'arquivo_path', 'slug', 'campanha_codigo', 'nf',
  'versao', 'versao_modelo', 'metrica_prevista', 'autor_nome', 'decidida_por', 'marcado_por', 'proximo_nome',
  // comparados no código com o texto em português: a tela traduz na exibição, com traduzirRotulo
  'status_segmento', 'qualidade',
  // códigos (ex.: tipo de sinal da auditoria)
  'sinal',
])

/** Campos com nomes próprios e também rótulos (ex.: nome do tipo de verba, nome da região): só a frase exata é traduzida. */
const SO_EXATO = new Set(['nome', 'regiao'])

/** Heurística de "parece português": acento ou palavra comum. Só serve para apontar o que faltou. */
const PARECE_PT = /[áéíóúãõçâêô]|\b(de|da|do|das|dos|em|para|com|sem|não|nao|meta|verba|ação|cliente|loja|prazo|dias)\b/i

function traduzirTexto(texto: string): string {
  const exato = TEXTOS_EN[texto]
  if (exato !== undefined) return exato
  for (const [modelo, montar] of MODELOS_EN) {
    const m = modelo.exec(texto)
    if (m) return montar(m)
  }
  if (PARECE_PT.test(texto)) (window.__AIM_FALTAS_EN ??= []).push(texto)
  return texto
}

function traduzir(valor: unknown, campo?: string): unknown {
  if (typeof valor === 'string') {
    if (campo && CAMPOS_FIXOS.has(campo)) return valor
    if (campo && SO_EXATO.has(campo)) return TEXTOS_EN[valor] ?? valor
    return traduzirTexto(valor)
  }
  if (Array.isArray(valor)) return valor.map((v) => traduzir(v, campo))
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) saida[k] = traduzir(v, k)
    return saida
  }
  return valor
}

/** Resposta dos dados no idioma ativo (em português, devolve o próprio valor). */
export function dadosNoIdioma<T>(valor: T): T {
  return EN ? (traduzir(valor) as T) : valor
}

/** Rótulo vindo dos dados, traduzido só na exibição (campos comparados no código, como status_segmento). */
export function traduzirRotulo(valor: string | null | undefined): string {
  if (!valor) return valor ?? ''
  return EN ? TEXTOS_EN[valor] ?? valor : valor
}
