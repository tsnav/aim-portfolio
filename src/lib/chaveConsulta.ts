/**
 * Chave de uma consulta ao banco, usada para gravar a resposta (modo gravar) e para achá-la no site estático.
 * A chave é a sequência de chamadas do construtor do supabase-js (schema, from, select, eq, order, range, rpc...)
 * com os argumentos, serializada de forma estável. Chamadas que não mudam o resultado ficam de fora.
 */

/** Um passo da cadeia: nome do método e argumentos. */
export type Passo = [string, unknown[]]

/** Métodos que não mudam a resposta e ficam fora da chave. */
const IGNORADOS = new Set(['abortSignal', 'throwOnError', 'returns', 'overrideTypes'])

/** Serialização estável: objetos com as chaves ordenadas, `undefined` vira ausência. */
function estavel(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(estavel)
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {}
    for (const k of Object.keys(valor as Record<string, unknown>).sort()) {
      const v = (valor as Record<string, unknown>)[k]
      if (v !== undefined) saida[k] = estavel(v)
    }
    return saida
  }
  return valor
}

export function chaveDaCadeia(cadeia: readonly Passo[]): string {
  return JSON.stringify(cadeia.filter(([m]) => !IGNORADOS.has(m)).map(([m, a]) => [m, estavel(a)]))
}

/** A cadeia termina em linha única (maybeSingle ou single): a resposta vazia é null, não lista. */
export function esperaLinhaUnica(cadeia: readonly Passo[]): boolean {
  return cadeia.some(([m]) => m === 'maybeSingle' || m === 'single')
}

/** Resposta gravada de uma consulta (o que o supabase-js devolve, sem o objeto de erro completo). */
export interface RespostaGravada {
  data: unknown
  error: { message: string } | null
  count?: number | null
  status?: number
}

/**
 * Hash da chave (cyrb53, 53 bits em hexadecimal): nome do arquivo de cada resposta no site estático.
 * A mesma conta está em ferramentas/gravar.mjs; o robô falha se duas chaves derem o mesmo hash.
 */
export function hashDaChave(chave: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/**
 * Índice dos dados de cada persona (`public/dados/<persona>/indice.json`). Cada resposta fica num arquivo
 * próprio (`<hash>.json` no estado inicial, `<id do estado em hash>-<hash>.json` depois de uma decisão),
 * baixado só quando a tela pede.
 */
export interface IndicePersona {
  persona: string
  usuario: { id: string; email: string }
  /** Hashes das consultas gravadas no estado inicial. */
  base: string[]
  /** Por decisão do tour: hash do id do estado e hashes das consultas que mudaram. */
  estados: Record<string, { pasta: string; consultas: string[]; resposta: RespostaGravada }>
  /** Caminho no bucket → arquivo servido pelo site (fotos de evidência). */
  arquivos: Record<string, string>
}
