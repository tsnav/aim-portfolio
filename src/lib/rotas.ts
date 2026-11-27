/** Tipo comum das listas de rotas por sessão (cada tela carregada sob demanda). */
import type { ComponentType, LazyExoticComponent } from 'react'

export interface RotaTela { caminho: string; Tela: LazyExoticComponent<ComponentType> }
