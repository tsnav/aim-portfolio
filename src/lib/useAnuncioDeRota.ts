/**
 * Anúncio de troca de tela para leitor de tela (WCAG 2.4.2 e 4.1.3): a cada rota nova, o título da aba passa a
 * ser o h1 da tela e o foco vai para esse h1. Espera o h1 aparecer (telas carregadas sob demanda e consultas)
 * observando o main por até 10 segundos.
 *
 * O foco só é movido depois que a pessoa interagiu com a página (tecla ou ponteiro): na primeira carga e nos
 * redirecionamentos automáticos o foco fica onde o navegador põe, e o primeiro Tab chega ao "Pular para o conteúdo".
 * (Um ref não basta: o StrictMode roda o efeito duas vezes em desenvolvimento.)
 */
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const TITULO_PADRAO = 'AIM · Allowance & Incentive Management'
const ESPERA_MAXIMA_MS = 10000
const ESPERA_MESMO_H1_MS = 1500

let houveInteracao = false
if (typeof window !== 'undefined') {
  const marcar = () => { houveInteracao = true }
  window.addEventListener('keydown', marcar, { capture: true, once: true })
  window.addEventListener('pointerdown', marcar, { capture: true, once: true })
}

/** Texto do h1, inclusive quando o título é um campo editável (ex.: nome do cenário no Simulador). */
function textoDoTitulo(h1: HTMLElement): string {
  const campo = h1.querySelector<HTMLInputElement>('input, textarea')
  return h1.textContent?.trim() || campo?.value?.trim() || h1.getAttribute('aria-label')?.trim() || ''
}

function anunciar(h1: HTMLElement): void {
  const texto = textoDoTitulo(h1)
  document.title = texto ? `${texto} · AIM` : TITULO_PADRAO
  if (!houveInteracao) return
  // Com campo editável dentro do h1, o foco vai para o campo (que tem nome acessível), não para um h1 vazio.
  const campo = h1.querySelector<HTMLElement>('input, textarea')
  if (campo && !h1.textContent?.trim()) {
    campo.focus({ preventScroll: true })
    return
  }
  h1.tabIndex = -1
  h1.focus({ preventScroll: true })
}

export function useAnuncioDeRota(): void {
  const { pathname } = useLocation()

  useEffect(() => {
    // Observa o documento inteiro: o main#conteudo pode ainda não existir (por exemplo, durante "Entrando na demo").
    const h1Atual = () => document.querySelector<HTMLElement>('#conteudo h1')
    const atual = h1Atual()
    let observador: MutationObserver | null = null
    let feito = false
    const concluir = (h1: HTMLElement) => {
      if (feito) return
      feito = true
      observador?.disconnect()
      anunciar(h1)
    }
    // O h1 da tela anterior pode continuar no DOM por um instante; espera um ciclo antes de ler.
    // (setTimeout e não requestAnimationFrame: este não dispara com a aba em segundo plano.)
    const quadro = window.setTimeout(() => {
      const h1 = h1Atual()
      if (h1 && h1 !== atual) return concluir(h1)
      observador = new MutationObserver(() => {
        const novo = h1Atual()
        if (novo && (novo !== atual || !atual?.isConnected)) concluir(novo)
      })
      observador.observe(document.body, { childList: true, subtree: true })
      // Mesma tela com outro parâmetro reaproveita o h1: depois de um tempo, lê o h1 que estiver na tela.
      if (h1) window.setTimeout(() => { const agora = h1Atual(); if (agora) concluir(agora) }, ESPERA_MESMO_H1_MS)
    }, 0)
    const limite = window.setTimeout(() => {
      observador?.disconnect()
      const h1 = h1Atual()
      if (h1) concluir(h1)
      else if (!feito) document.title = TITULO_PADRAO
    }, ESPERA_MAXIMA_MS)
    return () => {
      window.clearTimeout(quadro)
      window.clearTimeout(limite)
      observador?.disconnect()
    }
  }, [pathname])
}
