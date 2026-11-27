/** Limite de erro do app: uma falha de render vira mensagem com "Recarregar", não tela em branco. */
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BASE } from '@/lib/base'
import { tr } from '@/lib/idioma'

type Props = { children: ReactNode }
type Estado = { erro: Error | null }

/** Início de quem está na tela: o portal do parceiro volta ao /parceiro; o portal interno, ao /inicio. */
function inicioDaRotaAtual(): string {
  return window.location.pathname.startsWith(`${BASE}/parceiro`) ? `${BASE}/parceiro` : `${BASE}/inicio`
}

export class LimiteDeErro extends Component<Props, Estado> {
  state: Estado = { erro: null }

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro }
  }

  componentDidCatch(erro: Error, info: ErrorInfo): void {
    // registro para diagnóstico no console do navegador (mockup local, sem servidor de log)
    console.error('AIM: falha de render', erro, info.componentStack)
  }

  render() {
    if (!this.state.erro) return this.props.children
    return (
      <div role="alert" className="mx-auto mt-16 max-w-xl rounded-lg bg-superficie p-8 shadow-cartao">
        <h1 className="text-[22px] font-semibold">{tr('Esta tela não abriu.', 'This screen did not open.')}</h1>
        <p className="mt-2 text-tinta-2">{tr('Algo falhou ao montar a tela. Recarregue para tentar de novo; se continuar, volte ao início.', 'Something failed while building the screen. Reload to try again; if it keeps happening, go back to Home.')}</p>
        <details className="mt-3 text-[13px] text-tinta-2">
          <summary className="cursor-pointer font-medium">{tr('Detalhes técnicos (para o time)', 'Technical details (for the team)')}</summary>
          <p className="mt-1 break-words font-mono text-[12px]">{this.state.erro.message}</p>
        </details>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => window.location.reload()} className="h-[42px] rounded-sm bg-acento px-5 font-semibold text-white hover:bg-acento-forte">{tr('Recarregar', 'Reload')}</button>
          <a href={inicioDaRotaAtual()} className="inline-flex h-[42px] items-center rounded-sm px-5 font-semibold shadow-[inset_0_0_0_1px_var(--c-borda-campo)] hover:bg-superficie-2">{tr('Voltar ao início', 'Back to Home')}</a>
        </div>
      </div>
    )
  }
}
