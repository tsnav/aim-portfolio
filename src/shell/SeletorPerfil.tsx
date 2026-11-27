/** Troca de perfil ao vivo (4.3): entra com a persona, recalcula o escopo e avisa. */
import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, Loader2 } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PERSONAS, podeAcessar, type Persona } from '@/lib/perfis'
import { useSessao } from '@/lib/sessao'
import { mensagemDeErro } from '@/lib/supabase'
import { useAviso } from './aviso'
import { tr } from '@/lib/idioma'

function iniciais(nome: string): string {
  return nome.split(' ').map((p) => p[0]).slice(0, 2).join('')
}

export const CHAVE_ANTERIOR = 'aim-persona-anterior'

export function useTrocarPerfil() {
  const { trocarPerfil, perfil: atual } = useSessao()
  const navegar = useNavigate()
  const local = useLocation()
  const avisar = useAviso()
  return async (persona: Persona) => {
    try {
      if (persona.papel === 'cliente' && atual && atual.papel !== 'cliente') {
        try { window.sessionStorage.setItem(CHAVE_ANTERIOR, atual.persona.chave) } catch { /* sem armazenamento */ }
      }
      const p = await trocarPerfil(persona)
      if (p.papel === 'cliente') {
        navegar('/parceiro')
        avisar(tr(`Agora você vê como ${p.clienteNome}, no Portal do Parceiro.`, `You are now viewing as ${p.clienteNome}, in the Partner Portal.`))
        return
      }
      const escopo = p.regiaoNome ? `, ${p.regiaoNome}` : ''
      const caminho = local.pathname
      if (caminho.startsWith('/parceiro') || !podeAcessar(p.papel, caminho)) {
        navegar('/inicio')
        if (!caminho.startsWith('/parceiro') && caminho !== '/inicio') {
          avisar(tr(`Esta tela não faz parte do perfil ${persona.rotulo}. Agora você vê como ${p.nome}, ${p.cargo}${escopo}.`,
            `This screen is not part of the ${persona.rotulo} profile. You are now viewing as ${p.nome}, ${p.cargo}${escopo}.`))
          return
        }
      } else {
        // filtros de escopo saem da URL; período, status e vista ficam
        const params = new URLSearchParams(local.search)
        ;['regiao', 'vendedor', 'painel'].forEach((k) => params.delete(k))
        const q = params.toString()
        navegar(`${caminho}${q ? `?${q}` : ''}`, { replace: true })
      }
      avisar(tr(`Agora você vê como ${p.nome}, ${p.cargo}${escopo}.`, `You are now viewing as ${p.nome}, ${p.cargo}${escopo}.`))
    } catch (e) {
      avisar(mensagemDeErro(e), { tom: 'erro' })
    }
  }
}

export function SeletorPerfil() {
  const { perfil, trocando } = useSessao()
  const trocar = useTrocarPerfil()
  if (!perfil) return null
  const internas = PERSONAS.filter((p) => p.papel !== 'cliente')
  const clientes = PERSONAS.filter((p) => p.papel === 'cliente')
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={tr(`Trocar perfil. Perfil atual: ${perfil.persona.rotulo}, ${perfil.nome}`, `Switch profile. Current profile: ${perfil.persona.rotulo}, ${perfil.nome}`)}
        className="flex items-center gap-3 rounded-md py-1 pl-1 pr-2 text-left hover:bg-superficie-2">
        <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-tinta text-[13px] font-semibold text-papel">
          {trocando ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : iniciais(perfil.nome)}
        </span>
        <span className="hidden whitespace-nowrap text-[13px] font-semibold leading-tight md:block">
          {perfil.nome}
          <span className="ml-1 rounded-full bg-superficie-2 px-[7px] py-px text-[11px] font-semibold text-tinta-2">{perfil.persona.rotulo}</span>
          <small className="block text-[12px] font-normal text-tinta-3">{perfil.papel === 'cliente' ? perfil.clienteNome : perfil.cargo}{perfil.regiaoNome ? ` · ${perfil.regiaoNome}` : ''}</small>
        </span>
        <ChevronDown aria-hidden className="h-4 w-4 text-tinta-3" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} collisionPadding={8} className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-[340px] overflow-y-auto overscroll-contain rounded-md bg-superficie p-1 shadow-hover ring-1 ring-linha">
          <Menu.Label className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-tinta-3">{tr('Ver como', 'View as')}</Menu.Label>
          {internas.map((p) => {
            const atual = p.email === perfil.persona.email
            return (
              <Menu.Item key={p.chave} disabled={trocando} onSelect={() => { if (!atual) void trocar(p) }}
                className="flex min-h-[32px] cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1 text-[12px] leading-tight outline-none data-[highlighted]:bg-superficie-2 data-[highlighted]:shadow-[inset_2px_0_0_var(--c-acento)]">
                <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-superficie-2 text-[10px] font-semibold text-tinta-2">{iniciais(p.nome)}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{p.nome}</span>
                  <span className="block text-[11px] text-tinta-3">{p.rotulo} · {p.cargo}</span>
                </span>
                {atual && <><Check aria-hidden className="h-4 w-4 text-acento" /><span className="sr-only">{tr('perfil atual', 'current profile')}</span></>}
              </Menu.Item>
            )
          })}
          {clientes.length > 0 && (
            <>
              <Menu.Separator className="my-1 h-px bg-linha" />
              <Menu.Label className="px-2.5 pb-0.5 pt-1 text-[11px] font-semibold uppercase tracking-wide text-tinta-3">{tr('Parceiros (portal externo)', 'Partners (external portal)')}</Menu.Label>
              {clientes.map((p) => {
                const atual = p.email === perfil.persona.email
                return (
                  <Menu.Item key={p.chave} disabled={trocando} onSelect={() => { if (!atual) void trocar(p) }}
                    className="flex min-h-[32px] cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1 text-[12px] leading-tight outline-none data-[highlighted]:bg-superficie-2 data-[highlighted]:shadow-[inset_2px_0_0_var(--c-acento)]">
                    <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-acento-suave text-[10px] font-semibold text-acento-forte">{iniciais(p.cargo)}</span>
                    <span className="min-w-0 flex-1">
                      {/* nas personas de cliente, o cargo guarda o nome do cliente */}
                      <span className="font-semibold">{tr('Parceiro', 'Partner')}: {p.cargo}</span>
                      <span className="block text-[11px] text-tinta-3">{tr(`Abre o Portal do Parceiro (${p.nome})`, `Opens the Partner Portal (${p.nome})`)}</span>
                    </span>
                    {atual && <><Check aria-hidden className="h-4 w-4 text-acento" /><span className="sr-only">{tr('perfil atual', 'current profile')}</span></>}
                  </Menu.Item>
                )
              })}
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
