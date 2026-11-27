/**
 * Idioma do portal: inglês (padrão) ou português. É escolhido uma vez, antes de o app abrir:
 * `?lang=pt` ou `?lang=en` na URL (fica guardado), senão a escolha guardada, senão inglês.
 * Trocar de idioma recarrega a página, para nenhuma tela ficar com metade em cada idioma.
 */

export type Idioma = 'en' | 'pt'

const CHAVE = 'aim-idioma'

function detectar(): Idioma {
  try {
    const url = new URL(window.location.href)
    const pedido = url.searchParams.get('lang')
    if (pedido === 'en' || pedido === 'pt') {
      window.localStorage.setItem(CHAVE, pedido)
      return pedido
    }
    const guardado = window.localStorage.getItem(CHAVE)
    if (guardado === 'en' || guardado === 'pt') return guardado
  } catch {
    // sem armazenamento ou sem URL: fica o padrão
  }
  return 'en'
}

export const IDIOMA: Idioma = detectar()
export const EN = IDIOMA === 'en'
/** Locale dos formatadores (números, datas). */
export const LOCALE = EN ? 'en-US' : 'pt-BR'

if (typeof document !== 'undefined') document.documentElement.lang = EN ? 'en' : 'pt-BR'

/** Texto no idioma ativo: `tr('Pendências', 'Inbox')`. Os dois idiomas são obrigatórios. */
export function tr<T>(pt: T, en: T): T {
  return EN ? en : pt
}

/** Troca o idioma: guarda e recarrega a página sem o `?lang=` da URL. */
export function trocarIdioma(novo: Idioma): void {
  try { window.localStorage.setItem(CHAVE, novo) } catch { /* sem armazenamento: vale a URL */ }
  const url = new URL(window.location.href)
  url.searchParams.set('lang', novo)
  window.location.assign(`${url.pathname}${url.search}${url.hash}`)
}
