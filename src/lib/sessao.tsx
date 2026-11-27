/**
 * Sessão da demo: cada perfil é uma persona real do Supabase Auth local, então a RLS do banco
 * decide o que cada um enxerga (vendedor só os seus clientes, cliente só ele mesmo).
 * Trocar de perfil = entrar com outra persona (senha de demonstração do mockup local).
 * A sessão do Supabase é compartilhada entre abas: se outra aba trocar de perfil, esta recarrega o perfil.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAviso } from '@/shell/aviso'
import { supabase, portal } from './supabase'
import { tr } from './idioma'
import { PERSONA_PADRAO, personaPorChave, personaPorEmail, type Papel, type Persona } from './perfis'

const PARAMETRO_COMO = 'como'

const SENHA_DEMO = import.meta.env.VITE_SENHA_DEMO as string | undefined

export interface PerfilAtual {
  userId: string
  papel: Papel
  nome: string
  cargo: string
  persona: Persona
  vendedorId: number | null
  regiaoId: number | null
  regiaoNome: string | null
  clienteNome: string | null
}

interface ValorSessao {
  perfil: PerfilAtual | null
  carregando: boolean
  erro: string | null
  trocando: boolean
  trocarPerfil: (persona: Persona) => Promise<PerfilAtual>
}

const SessaoContexto = createContext<ValorSessao | null>(null)

/** Site estático: não há banco nem senha; "entrar" só escolhe a persona dos dados gravados. */
const ESTATICO = import.meta.env.VITE_MODO_DADOS === 'estatico'

async function entrar(persona: Persona): Promise<void> {
  if (!SENHA_DEMO && !ESTATICO) throw new Error(tr('Defina VITE_SENHA_DEMO em .env.local.', 'Set VITE_SENHA_DEMO in .env.local.'))
  const { error } = await supabase.auth.signInWithPassword({ email: persona.email, password: SENHA_DEMO ?? '' })
  if (error) throw new Error(tr(`Não foi possível entrar como ${persona.nome}: ${error.message}`, `Could not sign in as ${persona.nome}: ${error.message}`))
}

async function carregarPerfil(): Promise<PerfilAtual | null> {
  const { data } = await supabase.auth.getUser()
  const usuario = data.user
  if (!usuario) return null
  const persona = personaPorEmail(usuario.email)
  if (!persona) return null
  if (persona.papel === 'cliente') {
    const { data: cad } = await portal.from('meu_cadastro').select('nome_fantasia').maybeSingle()
    return {
      userId: usuario.id, papel: 'cliente', nome: persona.nome, cargo: persona.cargo, persona,
      vendedorId: null, regiaoId: null, regiaoNome: null, clienteNome: cad?.nome_fantasia ?? persona.cargo,
    }
  }
  const { data: p, error } = await supabase
    .from('perfil').select('papel, nome, cargo, vendedor_id, regiao_id').eq('user_id', usuario.id).single()
  if (error || !p) throw new Error(tr('Perfil da persona não encontrado no banco. Rode o seed da F3.', 'Persona profile not found in the database. Run the F3 seed.'))
  let regiaoId: number | null = p.regiao_id
  if (p.vendedor_id) {
    const { data: v } = await supabase.from('vendedor').select('regiao_id').eq('id', p.vendedor_id).single()
    regiaoId = v?.regiao_id ?? null
  }
  let regiaoNome: string | null = null
  if (regiaoId) {
    const { data: r } = await supabase.from('regiao').select('nome').eq('id', regiaoId).single()
    regiaoNome = r?.nome ?? null
  }
  return {
    userId: usuario.id, papel: p.papel as Papel, nome: p.nome, cargo: p.cargo, persona,
    vendedorId: p.vendedor_id, regiaoId, regiaoNome, clienteNome: null,
  }
}

/** Tira o ?como= da URL depois de aplicado: recarregar a página não deve trocar o perfil de novo. */
function removerParametroComo(): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(PARAMETRO_COMO)) return
  url.searchParams.delete(PARAMETRO_COMO)
  // mantém o history.state do React Router (índice da navegação)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const avisar = useAviso()
  const [perfil, setPerfil] = useState<PerfilAtual | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [trocando, setTrocando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // refs lidas no ouvinte de autenticação (registrado uma vez só)
  const perfilRef = useRef<PerfilAtual | null>(null)
  const ocupadoRef = useRef(true) // entrada inicial ou troca em andamento nesta aba
  perfilRef.current = perfil

  useEffect(() => {
    let ativo = true
    async function iniciar() {
      try {
        // Link de demo pode fixar o perfil: ?como=vendedor
        const como = personaPorChave(new URLSearchParams(window.location.search).get(PARAMETRO_COMO))
        const { data } = await supabase.auth.getSession()
        const atual = personaPorEmail(data.session?.user.email)
        if (como && como.email !== atual?.email) await entrar(como)
        else if (!data.session || !atual) await entrar(PERSONA_PADRAO)
        removerParametroComo()
        const p = await carregarPerfil()
        if (ativo) setPerfil(p)
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : tr('Falha ao entrar na demo.', 'Could not sign in to the demo.'))
      } finally {
        ocupadoRef.current = false
        if (ativo) setCarregando(false)
      }
    }
    void iniciar()
    return () => {
      ativo = false
    }
  }, [])

  // Outra aba trocou de perfil (a sessão do Supabase é compartilhada): recarrega o perfil real desta sessão.
  useEffect(() => {
    let ativo = true
    async function sincronizar() {
      try {
        const p = await carregarPerfil()
        if (!ativo || ocupadoRef.current) return
        if (!p) {
          // sessão encerrada ou de persona desconhecida: recomeça do zero
          window.location.reload()
          return
        }
        if (p.userId === perfilRef.current?.userId) return
        perfilRef.current = p
        queryClient.removeQueries()
        setPerfil(p)
        const quem = p.papel === 'cliente' ? p.clienteNome ?? p.nome : p.nome
        avisar(tr(`O perfil foi trocado em outra aba. Agora você vê como ${quem}.`, `The profile was switched in another tab. You are now viewing as ${quem}.`))
      } catch {
        if (ativo) window.location.reload()
      }
    }
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      const atual = perfilRef.current
      if (ocupadoRef.current || !atual) return
      if (sessao?.user.id === atual.userId) return
      // fora do callback: o supabase-js recomenda não chamar a API de auth dentro dele
      window.setTimeout(() => { void sincronizar() }, 0)
    })
    return () => {
      ativo = false
      data.subscription.unsubscribe()
    }
  }, [queryClient, avisar])

  const trocarPerfil = useCallback(async (persona: Persona) => {
    setTrocando(true)
    ocupadoRef.current = true
    try {
      await entrar(persona)
      const p = await carregarPerfil()
      if (!p) throw new Error(tr('Perfil não carregado.', 'Profile not loaded.'))
      perfilRef.current = p
      setPerfil(p)
      queryClient.removeQueries()
      return p
    } catch (e) {
      // a sessão pode ter mudado no meio do caminho: volta a mostrar o perfil real da sessão atual
      try {
        const real = await carregarPerfil()
        if (real && real.userId !== perfilRef.current?.userId) {
          perfilRef.current = real
          queryClient.removeQueries()
          setPerfil(real)
        }
      } catch {
        // sem perfil recuperável: mantém o atual; a próxima troca refaz a entrada
      }
      throw new Error(tr(`Não foi possível trocar para ${persona.nome}. Tente de novo.`, `Could not switch to ${persona.nome}. Try again.`), { cause: e })
    } finally {
      ocupadoRef.current = false
      setTrocando(false)
    }
  }, [queryClient])

  const valor = useMemo(() => ({ perfil, carregando, erro, trocando, trocarPerfil }),
    [perfil, carregando, erro, trocando, trocarPerfil])
  return <SessaoContexto.Provider value={valor}>{children}</SessaoContexto.Provider>
}

export function useSessao(): ValorSessao {
  const ctx = useContext(SessaoContexto)
  if (!ctx) throw new Error('useSessao fora do ProvedorSessao')
  return ctx
}

/** Perfil garantido (as telas só montam depois do login). */
export function usePerfil(): PerfilAtual {
  const { perfil } = useSessao()
  if (!perfil) throw new Error('Sem perfil carregado')
  return perfil
}
