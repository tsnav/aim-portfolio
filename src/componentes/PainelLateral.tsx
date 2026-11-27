/** Painel lateral (nível 3 do drill-down): 40% da largura, fecha com Esc, não cria breadcrumb. */
import { useCallback, useRef, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { tr } from '@/lib/idioma'

/**
 * Retorno de foco para Dialog do Radix aberto sem Dialog.Trigger (WCAG 2.4.3): guarda o elemento que tinha o foco
 * ao abrir e o devolve ao fechar. Se ele saiu do DOM (linha recarregada, tela trocada), o foco vai para main#conteudo.
 * Uso: `<Dialog.Content {...useRetornoDeFoco()}>`.
 */
export function useRetornoDeFoco() {
  const origem = useRef<HTMLElement | null>(null)
  // No onOpenAutoFocus o Radix ainda não moveu o foco: o activeElement é quem abriu o diálogo.
  const onOpenAutoFocus = useCallback(() => {
    const ativo = document.activeElement
    origem.current = ativo instanceof HTMLElement && ativo !== document.body ? ativo : null
  }, [])
  const onCloseAutoFocus = useCallback((e: Event) => {
    e.preventDefault()
    const anterior = origem.current
    origem.current = null
    if (anterior?.isConnected) {
      anterior.focus()
      return
    }
    document.getElementById('conteudo')?.focus({ preventScroll: true })
  }, [])
  return { onOpenAutoFocus, onCloseAutoFocus }
}

type PainelLateralProps = {
  aberto: boolean
  aoFechar: () => void
  titulo: ReactNode
  sub?: ReactNode
  children: ReactNode
  rodape?: ReactNode
}

export function PainelLateral({ aberto, aoFechar, titulo, sub, children, rodape }: PainelLateralProps) {
  const retornoDeFoco = useRetornoDeFoco()
  return (
    <Dialog.Root open={aberto} onOpenChange={(v) => { if (!v) aoFechar() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/20" />
        <Dialog.Content {...retornoDeFoco} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[640px] flex-col bg-papel shadow-painel outline-none lg:w-[40vw]">
          <div className="flex items-start justify-between gap-4 border-b border-linha px-4 py-6 sm:px-8">
            <div className="min-w-0">
              <Dialog.Title className="text-[20px] font-semibold leading-snug tracking-[-0.02em]">{titulo}</Dialog.Title>
              {sub ? <Dialog.Description className="mt-1 text-[13px] text-tinta-2">{sub}</Dialog.Description>
                : <Dialog.Description className="sr-only">{tr('Detalhe do item selecionado', 'Details of the selected item')}</Dialog.Description>}
            </div>
            <Dialog.Close className="inline-flex h-9 flex-none items-center gap-1 whitespace-nowrap rounded-sm px-2 text-[13px] font-semibold text-tinta-2 hover:bg-superficie-2">
              {tr('Fechar (Esc)', 'Close (Esc)')}<X aria-hidden className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-6 sm:px-8">{children}</div>
          {rodape && <div className="flex flex-wrap items-center gap-2 border-t border-linha px-4 py-4 sm:px-8">{rodape}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
