/** Rotas do Gross-to-Net (versão de portfólio: só a Cascata). */
import { lazy } from 'react'
import type { RotaTela } from '@/lib/rotas'

export const ROTAS_GTN: RotaTela[] = [
  { caminho: '/gtn/cascata', Tela: lazy(() => import('./CascataGtn')) },
]
