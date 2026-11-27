/**
 * Largura da tela para o navegador do celular. As telas internas foram feitas para o computador (cerca de
 * 1.020 px no mínimo): no celular elas abrem inteiras, com zoom afastado, e os diálogos fixos (boas-vindas,
 * tour) ficam dentro da área visível. O portal do parceiro usa a largura do aparelho.
 */
import { useEffect } from 'react'

const LARGURA_DO_APARELHO = 'width=device-width, initial-scale=1.0'
const LARGURA_INTERNA = 'width=1280'

export function useViewport(modo: 'interno' | 'aparelho'): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    if (!meta) return
    meta.content = modo === 'interno' ? LARGURA_INTERNA : LARGURA_DO_APARELHO
  }, [modo])
}
