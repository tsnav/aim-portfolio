/** Rotas da Central de Evidências. Cada tela é carregada sob demanda; App.tsx monta todas dentro do Layout. */
import { lazy } from 'react'
import type { RotaTela } from '@/lib/rotas'

export const ROTAS_EVIDENCIAS: RotaTela[] = [
  { caminho: '/evidencias', Tela: lazy(() => import('./EvidenciasFila')) },
  { caminho: '/evidencias/:id', Tela: lazy(() => import('./EvidenciaDetalhe')) },
]
