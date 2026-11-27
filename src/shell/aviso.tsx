/**
 * Aviso curto (toast) do shell: troca de perfil, decisões e erros.
 * Fecha sozinho em 6 s só quando é aviso de sucesso sem ação; pausa enquanto o mouse ou o foco estão nele (WCAG 2.2.1).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, OctagonAlert, X } from 'lucide-react'
import { tr } from '@/lib/idioma'

interface Aviso { id: number; texto: ReactNode; tom: 'ok' | 'erro'; acao?: { rotulo: string; aoClicar: () => void } }
type Mostrar = (texto: ReactNode, opcoes?: { tom?: 'ok' | 'erro'; acao?: Aviso['acao'] }) => void

const AvisoContexto = createContext<Mostrar | null>(null)
const DURACAO_MS = 6000

export function ProvedorAviso({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [pausado, setPausado] = useState(false)
  const contador = useRef(0)

  const mostrar = useCallback<Mostrar>((texto, opcoes) => {
    contador.current += 1
    setAviso({ id: contador.current, texto, tom: opcoes?.tom ?? 'ok', acao: opcoes?.acao })
  }, [])

  // Erro e aviso com ação ficam até a pessoa fechar; os demais fecham sozinhos, salvo enquanto pausados.
  const fechaSozinho = aviso !== null && aviso.tom !== 'erro' && !aviso.acao
  useEffect(() => {
    if (!fechaSozinho || pausado) return
    const t = window.setTimeout(() => setAviso(null), DURACAO_MS)
    return () => window.clearTimeout(t)
  }, [aviso, fechaSozinho, pausado])

  // Aviso novo começa sem pausa (o anterior pode ter saído com o mouse em cima)
  useEffect(() => { setPausado(false) }, [aviso?.id])

  return (
    <AvisoContexto.Provider value={mostrar}>
      {children}
      {createPortal(
        <div aria-live="polite" className="pointer-events-none fixed bottom-6 left-1/2 z-[60] -translate-x-1/2">
          {aviso && (
            <div key={aviso.id} role={aviso.tom === 'erro' ? 'alert' : 'status'}
              onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}
              onFocus={() => setPausado(true)}
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPausado(false) }}
              className="pointer-events-auto flex items-center gap-3 rounded-md bg-tinta px-4 py-3 text-[14px] text-papel shadow-hover">
              {aviso.tom === 'erro'
                ? <OctagonAlert aria-hidden className="h-4 w-4 text-[#F4A3B0]" />
                : <CheckCircle2 aria-hidden className="h-4 w-4 text-[#9FD4B5]" />}
              <span>{aviso.texto}</span>
              {aviso.acao && (
                <button type="button" onClick={() => { aviso.acao?.aoClicar(); setAviso(null) }}
                  className="font-semibold text-acento-medio underline underline-offset-2">{aviso.acao.rotulo}</button>
              )}
              <button type="button" aria-label={tr('Fechar aviso', 'Close notice')} onClick={() => setAviso(null)} className="-m-1.5 rounded-sm p-1.5 text-papel/70 hover:text-papel">
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </AvisoContexto.Provider>
  )
}

export function useAviso(): Mostrar {
  const ctx = useContext(AvisoContexto)
  if (!ctx) throw new Error('useAviso fora do ProvedorAviso')
  return ctx
}
