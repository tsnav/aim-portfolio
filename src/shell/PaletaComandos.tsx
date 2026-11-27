/** Ctrl+K (4.7): Ir para, Encontrar (clientes e ações) e Fazer. */
import { useEffect, useState } from 'react'
import { Command } from 'cmdk'
import * as Dialog from '@radix-ui/react-dialog'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileText, Plus, Search, Users } from 'lucide-react'
import { usePerfil } from '@/lib/sessao'
import { criaAcao, criaCampanha, podeAcessar } from '@/lib/perfis'
import { useAcoesAbertas, useClientes } from '@/dados/consulta'
import { DESTINOS } from './navegacao'
import { useRetornoDeFoco } from '@/componentes/PainelLateral'
import { tr } from '@/lib/idioma'

type PaletaProps = { aberta: boolean; aoMudar: (v: boolean) => void }

const ITEM = 'flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-[14px] data-[selected=true]:bg-superficie-2 data-[selected=true]:shadow-[inset_2px_0_0_var(--c-acento)]'
const GRUPO = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-tinta-3'

export function PaletaComandos({ aberta, aoMudar }: PaletaProps) {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [texto, setTexto] = useState('')
  const clientes = useClientes()
  const acoes = useAcoesAbertas()
  const retornoDeFoco = useRetornoDeFoco()

  useEffect(() => {
    function atalho(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); aoMudar(!aberta) }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [aberta, aoMudar])

  function ir(caminho: string) {
    aoMudar(false)
    setTexto('')
    navegar(caminho)
  }

  const codigo = texto.trim().toUpperCase()
  const destinos = DESTINOS.filter((d) => podeAcessar(perfil.papel, d.para))
  return (
    <Dialog.Root open={aberta} onOpenChange={(v) => { if (!v) setTexto(''); aoMudar(v) }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/25" />
        <Dialog.Content {...retornoDeFoco} className="fixed left-1/2 top-[12vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-lg bg-superficie shadow-moldura outline-none">
          <Dialog.Title className="sr-only">{tr('Busca global', 'Global search')}</Dialog.Title>
          <Dialog.Description className="sr-only">{tr('Ir para uma tela, encontrar cliente ou ação, ou fazer algo', 'Go to a screen, find a customer or action, or do something')}</Dialog.Description>
          <Command label={tr('Busca global', 'Global search')} shouldFilter>
            <div className="flex items-center gap-2 border-b border-linha px-4 focus-within:shadow-[inset_0_-2px_0_var(--c-acento)]">
              <Search aria-hidden className="h-4 w-4 text-tinta-3" />
              <Command.Input value={texto} onValueChange={setTexto} placeholder={tr('Buscar cliente, ação, tela ou digite um código (AC-, CL-)', 'Search a customer, action, or screen, or type a code (AC-, CL-)')}
                className="h-14 w-full bg-transparent text-[15px] outline-none focus-visible:outline-none placeholder:text-tinta-3" />
            </div>
            <Command.List className="max-h-[60vh] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-6 text-center text-[13px] text-tinta-2">{tr(`Nada encontrado para “${texto}”.`, `Nothing found for “${texto}”.`)}</Command.Empty>
              {/^(AC|CL)-\d+$/.test(codigo) && (
                <Command.Group heading={tr('Abrir pelo código', 'Open by code')} className={GRUPO}>
                  <Command.Item value={`codigo ${codigo}`} onSelect={() => ir(codigo.startsWith('AC') ? `/verbas/acoes/${codigo}` : `/clientes/${codigo}`)} className={ITEM}>
                    <ArrowRight aria-hidden className="h-4 w-4 text-tinta-3" />{tr(`Abrir ${codigo}`, `Open ${codigo}`)}
                  </Command.Item>
                </Command.Group>
              )}
              <Command.Group heading={tr('Ir para', 'Go to')} className={GRUPO}>
                {destinos.map((d) => (
                  <Command.Item key={d.para} value={tr(`ir ${d.rotulo}`, `go ${d.rotulo}`)} onSelect={() => ir(d.para)} className={ITEM}>
                    <ArrowRight aria-hidden className="h-4 w-4 text-tinta-3" />{d.rotulo}
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading={tr('Encontrar', 'Find')} className={GRUPO}>
                {(clientes.data ?? []).map((c) => (
                  <Command.Item key={c.codigo} value={tr(`cliente ${c.nome_fantasia} ${c.codigo} ${c.grupo_economico}`, `customer ${c.nome_fantasia} ${c.codigo} ${c.grupo_economico}`)} onSelect={() => ir(`/clientes/${c.codigo}`)} className={ITEM}>
                    <Users aria-hidden className="h-4 w-4 text-tinta-3" />
                    <span className="flex-1">{c.nome_fantasia}</span><span className="num text-[12px] text-tinta-3">{c.codigo}</span>
                  </Command.Item>
                ))}
                {(acoes.data ?? []).map((a) => (
                  <Command.Item key={a.codigo} value={tr(`acao ${a.codigo} ${a.tipo_nome} ${a.cliente}`, `action ${a.codigo} ${a.tipo_nome} ${a.cliente}`)} onSelect={() => ir(`/verbas/acoes/${a.codigo}`)} className={ITEM}>
                    <FileText aria-hidden className="h-4 w-4 text-tinta-3" />
                    <span className="flex-1">{a.tipo_nome} · {a.cliente}</span><span className="num text-[12px] text-tinta-3">{a.codigo}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              {/* versão de portfólio: os formulários de criação ficam fora (as rotas são fechadas em lib/perfis.ts) */}
              {((criaAcao(perfil.papel) && podeAcessar(perfil.papel, '/verbas/acoes/nova')) || (criaCampanha(perfil.papel) && podeAcessar(perfil.papel, '/verbas/campanhas/nova'))) && (
                <Command.Group heading={tr('Fazer', 'Do')} className={GRUPO}>
                  {criaAcao(perfil.papel) && (
                    <Command.Item value={tr('fazer criar ação', 'do create action')} onSelect={() => ir('/verbas/acoes/nova')} className={ITEM}>
                      <Plus aria-hidden className="h-4 w-4 text-tinta-3" />{tr('Criar ação', 'Create action')}
                    </Command.Item>
                  )}
                  {criaCampanha(perfil.papel) && (
                    <Command.Item value={tr('fazer criar campanha', 'do create campaign')} onSelect={() => ir('/verbas/campanhas/nova')} className={ITEM}>
                      <Plus aria-hidden className="h-4 w-4 text-tinta-3" />{tr('Criar campanha', 'Create campaign')}
                    </Command.Item>
                  )}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
