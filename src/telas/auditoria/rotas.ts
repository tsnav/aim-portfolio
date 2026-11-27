/** Rotas de Auditoria (versão de portfólio: Riscos e o caso). Cada tela é carregada sob demanda; App.tsx monta todas. */
import { lazy } from 'react'
import type { RotaTela } from '@/lib/rotas'

export const ROTAS_AUDITORIA: RotaTela[] = [
  { caminho: '/auditoria/riscos', Tela: lazy(() => import('./Riscos')) },
  { caminho: '/auditoria/anomalias/:id', Tela: lazy(() => import('./Anomalia')) },
]
