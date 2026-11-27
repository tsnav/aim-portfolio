/** Erro de carregamento no portal do parceiro: frase simples e botão "Tentar de novo" (refaz as consultas da tela). */
import { useState } from 'react'
import { OctagonAlert, RotateCcw } from 'lucide-react'
import { Botao } from '@/componentes/base'
import { tr } from '@/lib/idioma'

interface ErroPortalProps {
  mensagem: string
  /** Refaz as consultas que falharam (refetch das queries da tela). */
  aoTentar: () => Promise<unknown> | void
}

export function ErroPortal({ mensagem, aoTentar }: ErroPortalProps) {
  const [tentando, setTentando] = useState(false)
  async function tentar() {
    setTentando(true)
    try { await aoTentar() } finally { setTentando(false) }
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-md bg-critico-bg p-4 text-[14px]">
      <p className="flex items-start gap-2 text-tinta"><OctagonAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none text-critico" />{mensagem}</p>
      <Botao carregando={tentando} icone={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => void tentar()}>{tr('Tentar de novo', 'Try again')}</Botao>
    </div>
  )
}
