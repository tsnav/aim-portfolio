/** Rotas do Simulador (versão de portfólio: só o cenário aberto pela aprovação do Co-Op, CN-0003). */
import { lazy } from 'react'
import type { RotaTela } from '@/lib/rotas'

export const ROTAS_SIMULADOR: RotaTela[] = [
  { caminho: '/simulador/:cenarioId', Tela: lazy(() => import('./Cenario')) },
]
