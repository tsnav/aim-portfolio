/**
 * Cliente do site estático (modo "estatico"): mesma interface usada pelo app (from, select, eq, rpc, schema, auth, storage),
 * sem banco. Cada consulta é achada pela chave da cadeia de chamadas: o índice da persona (public/dados/<chave>/indice.json)
 * diz se ela foi gravada, e a resposta vem do arquivo da chave, baixado quando a tela pede. Os dados foram gravados do
 * banco local com a RLS de cada perfil (ferramentas/gravar.mjs). As decisões do tour trocam o estado da demo (localStorage);
 * "Resetar demo" volta ao estado inicial.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { chaveDaCadeia, esperaLinhaUnica, hashDaChave, type IndicePersona, type Passo, type RespostaGravada } from './chaveConsulta'
import { dadosNoIdioma } from './dadosEn'
import { tr } from './idioma'
import { AVISO_SEM_ESTADO, ESCRITAS_SEM_ESTADO, RESETAR, idDaEscrita } from './escritas'
import { PERSONAS } from './perfis'

const CHAVE_PERSONA = 'aim-estatico-persona'
const CHAVE_ESTADOS = 'aim-estatico-estados'
const BASE = import.meta.env.BASE_URL

/** Aviso para o que o visitante abre fora dos dados gravados (ex.: segunda página de uma tabela longa). */
const SEM_DADO = tr(
  'Este item não faz parte dos dados gravados desta demonstração. Siga o tour ou volte ao Início para ver os casos completos.',
  'This item is not part of the recorded data in this demo. Follow the tour or go back to Home to see the complete cases.',
)

declare global {
  interface Window {
    /** Consultas sem resposta gravada (o roteiro de verificação confere que fica vazio). */
    __AIM_FALTAS?: string[]
  }
}

/** Índice carregado de cada persona, com conjuntos para busca rápida. */
interface Indice {
  dados: IndicePersona
  base: Set<string>
  estados: Map<string, { pasta: string; consultas: Set<string>; resposta: RespostaGravada }>
}

const indices = new Map<string, Promise<Indice>>()
const respostas = new Map<string, Promise<RespostaGravada>>()

function lerLocal(chave: string): string | null {
  try { return window.localStorage.getItem(chave) } catch { return null }
}
function gravarLocal(chave: string, valor: string | null) {
  try { if (valor === null) window.localStorage.removeItem(chave); else window.localStorage.setItem(chave, valor) } catch { /* armazenamento indisponível */ }
}

function chavePersona(email: string): string {
  const p = PERSONAS.find((x) => x.email === email)
  if (!p) throw new Error(tr(`Persona desconhecida: ${email}`, `Unknown persona: ${email}`))
  return p.chave
}

function indice(email: string): Promise<Indice> {
  const chave = chavePersona(email)
  let i = indices.get(chave)
  if (!i) {
    i = fetch(`${BASE}dados/${chave}/indice.json`).then(async (r) => {
      if (!r.ok) throw new Error(tr(`Dados da demo não encontrados para ${chave} (${r.status}).`, `Demo data not found for ${chave} (${r.status}).`))
      const dados = await r.json() as IndicePersona
      return {
        dados,
        base: new Set(dados.base),
        estados: new Map(Object.entries(dados.estados).map(([id, e]) => [id, { ...e, consultas: new Set(e.consultas) }])),
      }
    })
    indices.set(chave, i)
  }
  return i
}

/** Baixa (uma vez) a resposta gravada de um arquivo da persona. */
function baixar(persona: string, arquivo: string): Promise<RespostaGravada> {
  const url = `${BASE}dados/${persona}/${arquivo}.json`
  let r = respostas.get(url)
  if (!r) {
    r = fetch(url).then((x) => {
      if (!x.ok) throw new Error(tr(`Dado da demo não encontrado (${x.status}).`, `Demo data not found (${x.status}).`))
      return x.json() as Promise<RespostaGravada>
    })
    respostas.set(url, r)
  }
  return r
}

function estadosAtivos(): string[] {
  try { return JSON.parse(lerLocal(CHAVE_ESTADOS) ?? '[]') as string[] } catch { return [] }
}

function personaAtual(): string | null {
  return lerLocal(CHAVE_PERSONA)
}

/** Resposta da consulta: o estado mais recente que a gravou vence; sem gravação, resposta vazia (e registro da falta). */
/** Resposta gravada com as frases no idioma ativo (os dados foram gravados em português). */
function noIdioma(r: RespostaGravada): RespostaGravada {
  return { ...r, data: dadosNoIdioma(r.data) }
}

async function responder(ind: Indice, chave: string, linhaUnica: boolean): Promise<RespostaGravada> {
  const hash = hashDaChave(chave)
  const estados = estadosAtivos()
  for (let i = estados.length - 1; i >= 0; i--) {
    const e = ind.estados.get(estados[i])
    if (e?.consultas.has(hash)) return noIdioma(await baixar(ind.dados.persona, `${e.pasta}-${hash}`))
  }
  if (ind.base.has(hash)) return noIdioma(await baixar(ind.dados.persona, hash))
  ;(window.__AIM_FALTAS ??= []).push(chave)
  console.warn('[AIM estático] consulta sem dado gravado:', chave, linhaUnica ? '(linha única)' : '')
  // a tela mostra o aviso no lugar de um vazio enganoso ("fora do seu escopo")
  return { data: null, error: { message: SEM_DADO }, count: 0, status: 404 }
}

function escrever(ind: Indice, funcao: string, args: unknown): RespostaGravada {
  if (funcao === RESETAR) {
    const n = estadosAtivos().length
    gravarLocal(CHAVE_ESTADOS, null)
    return { data: n, error: null }
  }
  const id = idDaEscrita(funcao, args)
  const estado = id ? ind.estados.get(id) : undefined
  if (id && estado) {
    gravarLocal(CHAVE_ESTADOS, JSON.stringify([...estadosAtivos().filter((x) => x !== id), id]))
    return estado.resposta
  }
  return { data: null, error: { message: AVISO_SEM_ESTADO } }
}

async function executar(cadeia: Passo[]): Promise<RespostaGravada> {
  const email = personaAtual()
  if (!email) return { data: null, error: { message: tr('Sem perfil na demo.', 'No profile in the demo.') } }
  const ind = await indice(email)
  const rpc = cadeia.find(([m]) => m === 'rpc')
  if (rpc) {
    const [funcao, args] = rpc[1] as [string, unknown]
    if (funcao === RESETAR || idDaEscrita(funcao, args) || ESCRITAS_SEM_ESTADO.has(funcao)) return escrever(ind, funcao, args)
  }
  return responder(ind, chaveDaCadeia(cadeia), esperaLinhaUnica(cadeia))
}

/** Construtor que só acumula a cadeia e responde quando é aguardado (como o do supabase-js). */
function construtor(cadeia: Passo[]): unknown {
  const alvo = function () { /* alvo do Proxy */ }
  return new Proxy(alvo, {
    get(_t, prop) {
      if (prop === 'then') {
        return (ok: (x: unknown) => unknown, falha: (e: unknown) => unknown) => executar(cadeia).then(ok, falha)
      }
      if (typeof prop !== 'string') return undefined
      return (...args: unknown[]) => construtor([...cadeia, [prop, args]])
    },
  })
}

type Ouvinte = (evento: string, sessao: unknown) => void
const ouvintes = new Set<Ouvinte>()

function sessaoDe(ind: Indice) {
  return { user: { id: ind.dados.usuario.id, email: ind.dados.usuario.email }, access_token: 'demo-estatica' }
}

const auth = {
  async getSession() {
    const email = personaAtual()
    if (!email) return { data: { session: null }, error: null }
    return { data: { session: sessaoDe(await indice(email)) }, error: null }
  },
  async getUser() {
    const email = personaAtual()
    if (!email) return { data: { user: null }, error: null }
    return { data: { user: sessaoDe(await indice(email)).user }, error: null }
  },
  async signInWithPassword({ email }: { email: string; password?: string }) {
    try {
      const ind = await indice(email)
      gravarLocal(CHAVE_PERSONA, email)
      const sessao = sessaoDe(ind)
      ouvintes.forEach((o) => o('SIGNED_IN', sessao))
      return { data: { session: sessao, user: sessao.user }, error: null }
    } catch (e) {
      return { data: { session: null, user: null }, error: { message: e instanceof Error ? e.message : tr('Falha ao entrar.', 'Could not sign in.') } }
    }
  },
  async signOut() {
    gravarLocal(CHAVE_PERSONA, null)
    ouvintes.forEach((o) => o('SIGNED_OUT', null))
    return { error: null }
  },
  onAuthStateChange(ouvinte: Ouvinte) {
    ouvintes.add(ouvinte)
    return { data: { subscription: { unsubscribe: () => { ouvintes.delete(ouvinte) } } } }
  },
}

const storage = {
  from: (bucket: string) => ({
    list: (pasta?: string, opcoes?: Record<string, unknown>) => executar([['storage', [bucket]], ['list', [pasta, opcoes]]]),
    async createSignedUrl(caminho: string) {
      const email = personaAtual()
      const ind = email ? await indice(email) : null
      const arquivo = ind?.dados.arquivos[caminho]
      if (!arquivo) return { data: null, error: { message: tr('Arquivo não disponível na demonstração.', 'File not available in the demo.') } }
      return { data: { signedUrl: `${BASE}${arquivo}` }, error: null }
    },
    async upload() { return { data: null, error: { message: AVISO_SEM_ESTADO } } },
    async remove() { return { data: null, error: null } },
  }),
}

export function criarCliente(): SupabaseClient {
  const cliente = {
    from: (tabela: string) => construtor([['from', [tabela]]]),
    rpc: (nome: string, args?: object) => construtor([['rpc', [nome, args ?? {}]]]),
    schema: (schema: string) => ({
      from: (tabela: string) => construtor([['schema', [schema]], ['from', [tabela]]]),
      rpc: (nome: string, args?: object) => construtor([['schema', [schema]], ['rpc', [nome, args ?? {}]]]),
    }),
    auth,
    storage,
  }
  return cliente as unknown as SupabaseClient
}
