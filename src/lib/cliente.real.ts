/**
 * Cliente do Supabase local (modos "ao_vivo" e "gravar"). No modo gravar, cada consulta é guardada em
 * window.__AIM_GRAVACAO com a chave da cadeia de chamadas, para o robô de gravação montar o site estático.
 *
 * Tradução de nomes: o banco local guarda os nomes da versão original. Se existir privado/nomes.json (arquivo
 * local, fora do repositório), este cliente traduz na ida (colunas e domínio do e-mail) e na volta (colunas,
 * valores e textos), para que a tela e os dados gravados já saiam com os nomes da versão de portfólio.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { chaveDaCadeia, type Passo, type RespostaGravada } from './chaveConsulta'
import { dadosNoIdioma } from './dadosEn'

interface Nomes {
  dominioEmailBanco: string
  dominioEmailPublico: string
  colunas: Record<string, string>
  valoresExatos: Record<string, Record<string, string>>
  substituicoes: [string, string, { palavra?: boolean }?][]
}

const NOMES: Nomes | null = Object.values(import.meta.glob<Nomes>('/privado/nomes.json', { eager: true, import: 'default' }))[0] ?? null

const escapar = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Coluna nova → coluna do banco (ida). */
const COLUNA_BANCO = new Map(Object.entries(NOMES?.colunas ?? {}).map(([antiga, nova]) => [nova, antiga]))
const TROCAS = (NOMES?.substituicoes ?? []).map(([de, para, o]) => [o?.palavra ? new RegExp(`\\b${escapar(de)}\\b`, 'g') : de, para] as const)

function traduzirTexto(texto: string): string {
  let t = texto
  for (const [de, para] of TROCAS) t = typeof de === 'string' ? t.split(de).join(para) : t.replace(de, para)
  return t
}

/** Volta do banco: renomeia colunas, troca valores de atributo e textos. */
function traduzirResposta(valor: unknown, campo?: string): unknown {
  if (!NOMES) return valor
  if (typeof valor === 'string') {
    const exato = campo ? NOMES.valoresExatos[campo]?.[valor] : undefined
    return exato ?? traduzirTexto(valor)
  }
  if (Array.isArray(valor)) return valor.map((v) => traduzirResposta(v, campo))
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      const chave = NOMES.colunas[k] ?? k
      saida[chave] = traduzirResposta(v, chave)
    }
    return saida
  }
  return valor
}

/** Ida para o banco: nomes novos de coluna voltam ao nome do banco nos argumentos. */
function traduzirArgs(metodo: string, args: unknown[]): unknown[] {
  if (COLUNA_BANCO.size === 0) return args
  return args.map((a, i) => {
    if (typeof a !== 'string') return a
    if (metodo === 'select' && i === 0) {
      let t = a
      for (const [nova, antiga] of COLUNA_BANCO) t = t.replace(new RegExp(`\\b${escapar(nova)}\\b`, 'g'), antiga)
      return t
    }
    return COLUNA_BANCO.get(a) ?? a
  })
}

function emailParaBanco(email: string): string {
  return NOMES ? email.replace(`@${NOMES.dominioEmailPublico}`, `@${NOMES.dominioEmailBanco}`) : email
}
function emailDoBanco<T>(objeto: T): T {
  if (!NOMES || !objeto) return objeto
  return JSON.parse(JSON.stringify(objeto).split(`@${NOMES.dominioEmailBanco}`).join(`@${NOMES.dominioEmailPublico}`)) as T
}

interface Gravacao {
  /** Estado atual da gravação: 'base' ou o id de uma escrita do tour. */
  estado: string
  respostas: Record<string, Record<string, RespostaGravada>>
  /** Caminho no bucket → URL assinada (o robô baixa o arquivo). */
  arquivos: Record<string, string>
  pendentes: number
}

declare global {
  interface Window { __AIM_GRAVACAO?: Gravacao }
}

const GRAVAR = import.meta.env.VITE_MODO_DADOS === 'gravar'

function gravacao(): Gravacao {
  // o robô define o estado em sessionStorage antes de abrir a página (vale para a aba inteira)
  if (!window.__AIM_GRAVACAO) {
    const estado = window.sessionStorage.getItem('aim-gravacao-estado') ?? 'base'
    window.__AIM_GRAVACAO = { estado, respostas: {}, arquivos: {}, pendentes: 0 }
  }
  return window.__AIM_GRAVACAO
}

function registrar(cadeia: Passo[], r: { data: unknown; error: { message: string } | null; count?: number | null; status?: number }) {
  const g = gravacao()
  const chave = chaveDaCadeia(cadeia)
  // erro de rede não vira dado: o robô vê a falha na tela e repete
  if (r.error && !('code' in r.error)) return
  ;(g.respostas[g.estado] ??= {})[chave] = { data: r.data, error: r.error ? { message: r.error.message } : null, count: r.count ?? null, status: r.status }
}

/** Embrulha um construtor do supabase-js: repassa cada chamada e grava a resposta final com a cadeia. */
function embrulhar<T extends object>(alvo: T, cadeia: Passo[]): T {
  return new Proxy(alvo, {
    get(t, prop, receptor) {
      const v = Reflect.get(t, prop, receptor)
      if (prop === 'then') {
        return (ok: (x: unknown) => unknown, falha: (e: unknown) => unknown) => {
          const g = gravacao()
          g.pendentes++
          return (t as unknown as PromiseLike<{ data: unknown; error: { message: string } | null }>).then((bruta) => {
            // os dados gravados ficam em português; o idioma é aplicado na leitura, como no site estático
            const r = { ...bruta, data: traduzirResposta(bruta.data) }
            const naTela = { ...r, data: dadosNoIdioma(r.data) }
            if (GRAVAR) registrar(cadeia, r)
            g.pendentes--
            return naTela
          }, (e) => { g.pendentes--; throw e }).then(ok, falha)
        }
      }
      if (typeof v === 'function' && typeof prop === 'string') {
        return (...args: unknown[]) => {
          const r = v.apply(t, traduzirArgs(prop, args))
          return r && typeof r === 'object' ? embrulhar(r, [...cadeia, [prop, args]]) : r
        }
      }
      return v
    },
  })
}

/** Autenticação com o domínio de e-mail traduzido (as personas do app usam o domínio público). */
function authTraduzida(real: SupabaseClient) {
  const a = real.auth
  return {
    signInWithPassword: (c: { email: string; password: string }) => a.signInWithPassword({ ...c, email: emailParaBanco(c.email) }),
    getUser: async () => emailDoBanco(await a.getUser()),
    getSession: async () => emailDoBanco(await a.getSession()),
    signOut: () => a.signOut(),
    onAuthStateChange: (ouvinte: (evento: string, sessao: unknown) => void) => a.onAuthStateChange((e, s) => ouvinte(e, emailDoBanco(s))),
  }
}

function clienteTraduzido(real: SupabaseClient): SupabaseClient {
  const storage = {
    from: (bucket: string) => {
      const b = real.storage.from(bucket)
      return {
        list: async (pasta?: string, opcoes?: Record<string, unknown>) => {
          const r = await b.list(pasta, opcoes)
          if (GRAVAR) registrar([['storage', [bucket]], ['list', [pasta, opcoes]]], r)
          return r
        },
        createSignedUrl: async (caminho: string, validade: number) => {
          const r = await b.createSignedUrl(caminho, validade)
          if (r.data?.signedUrl) gravacao().arquivos[caminho] = r.data.signedUrl
          return r
        },
      }
    },
  }
  return new Proxy(real, {
    get(t, prop, receptor) {
      if (prop === 'from') return (tabela: string) => embrulhar(t.from(tabela), [['from', [tabela]]])
      if (prop === 'rpc') return (nome: string, args?: object) => embrulhar(t.rpc(nome, args), [['rpc', [nome, args ?? {}]]])
      if (prop === 'schema') {
        return (schema: string) => {
          const s = t.schema(schema)
          return {
            from: (tabela: string) => embrulhar(s.from(tabela), [['schema', [schema]], ['from', [tabela]]]),
            rpc: (nome: string, args?: object) => embrulhar(s.rpc(nome, args), [['schema', [schema]], ['rpc', [nome, args ?? {}]]]),
          }
        }
      }
      if (prop === 'storage') return storage
      if (prop === 'auth') return authTraduzida(t)
      return Reflect.get(t, prop, receptor)
    },
  })
}

export function criarCliente(): SupabaseClient {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !chave) {
    throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.local.')
  }
  const real = createClient(url, chave, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'aim-sessao' },
  })
  return clienteTraduzido(real)
}
