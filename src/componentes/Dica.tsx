/**
 * Dicas ao passar o mouse (revisão de telas, 10/11/2026): explicam o que é cada cartão, valor, coluna ou selo
 * e, quando é número, a conta. Sem sinal visual no elemento, por decisão de produto. Os textos ficam no
 * glossário central (src/lib/glossario); o componente só busca e mostra.
 */
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { explicar } from '@/lib/glossario'
import { tr } from '@/lib/idioma'

/** Atraso curto para a dica não piscar ao atravessar a tela; entre elementos vizinhos ela troca sem espera. */
const ATRASO_MS = 300
const ATRASO_ENTRE_MS = 150
/** Marcadores da conta no texto da dica (o glossário em inglês usa os dois). */
const MARCADORES_CONTA = tr(['Conta:'], ['Calculation:', 'Formula:'])

export function ProvedorDicas({ children }: { children: ReactNode }) {
  return <Tooltip.Provider delayDuration={ATRASO_MS} skipDelayDuration={ATRASO_ENTRE_MS}>{children}</Tooltip.Provider>
}

/** Texto explícito (string), sem dica (false) ou busca no glossário pelo termo e contexto. */
export type FonteDica = string | false | undefined

/** Resolve a dica: o texto passado vence; sem ele, procura o termo no glossário. */
export function textoDaDica(dica: FonteDica, termo: ReactNode, contexto?: string): string | undefined {
  if (dica === false) return undefined
  if (dica) return dica
  return typeof termo === 'string' ? explicar(termo, contexto) : undefined
}

/** Separa "o que é" da conta para a dica mostrar a conta em linha própria. */
function Conteudo({ texto }: { texto: string }) {
  const marcador = MARCADORES_CONTA.find((m) => texto.includes(m))
  if (!marcador) return <p>{texto}</p>
  const i = texto.indexOf(marcador)
  const oQue = texto.slice(0, i).trim()
  const conta = texto.slice(i + marcador.length).trim()
  return (
    <>
      {oQue && <p>{oQue}</p>}
      <p className={oQue ? 'mt-1.5 border-t border-white/15 pt-1.5 text-white/85' : 'text-white/85'}>
        <b className="font-semibold text-white">{marcador}</b> {conta}
      </p>
    </>
  )
}

type DicaProps = { texto: string | undefined; children: ReactElement; lado?: 'top' | 'bottom' | 'left' | 'right' }

/** Envolve um elemento (que repassa ref) com a dica. Sem texto, devolve o elemento como está. */
export function Dica({ texto, children, lado = 'top' }: DicaProps) {
  if (!texto || !isValidElement(children)) return children
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={lado} sideOffset={6} collisionPadding={8}
          className="z-[60] max-w-[320px] rounded-md bg-tinta px-3 py-2 text-left text-[12.5px] font-normal normal-case leading-[1.45] tracking-normal text-white shadow-[0_8px_24px_-8px_rgba(29,27,25,.45)]">
          <Conteudo texto={texto} />
          <Tooltip.Arrow className="fill-tinta" width={10} height={5} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

type TermoProps = { children: ReactNode; dica?: FonteDica; contexto?: string; className?: string }

/** Rótulo solto (cabeçalho de tabela feita à mão, legenda, título): busca a dica pelo próprio texto. */
export function Termo({ children, dica, contexto, className }: TermoProps) {
  const texto = textoDaDica(dica, children, contexto)
  if (!texto) return <>{children}</>
  return <Dica texto={texto}><span className={className}>{children}</span></Dica>
}
