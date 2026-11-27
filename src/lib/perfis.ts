/**
 * Perfis da demo: personas fixas (dados/gerador/personas.py) e o que cada papel vê
 * (matriz perfil × sessão).
 */

import { tr } from './idioma'

export type Papel =
  | 'diretoria' | 'gerente_senior' | 'gerente' | 'vendedor' | 'controller' | 'financas'
  | 'trade' | 'rgm' | 'pricing' | 'operacoes' | 'supply' | 'cliente'

export interface Persona {
  chave: string
  papel: Papel
  email: string
  nome: string
  cargo: string
  rotulo: string
}

/**
 * Versão de portfólio: 4 visões (Diretoria, Vendedor, Finanças com o Controller e Parceiro).
 * Os demais papéis continuam no tipo Papel e em NOME_PAPEL porque aparecem no histórico das aprovações.
 */
export const PERSONAS: readonly Persona[] = [
  { chave: 'diretoria', papel: 'diretoria', email: 'marina.duarte@veltra.example', nome: 'Marina Duarte', cargo: tr('Diretora Comercial', 'Commercial Director'), rotulo: tr('Diretoria', 'Leadership') },
  { chave: 'vendedor', papel: 'vendedor', email: 'rafael.lima@veltra.example', nome: 'Rafael Lima', cargo: tr('Vendedor', 'Sales rep'), rotulo: tr('Vendedor', 'Sales rep') },
  { chave: 'controller', papel: 'controller', email: 'paulo.mendes@veltra.example', nome: 'Paulo Mendes', cargo: 'Controller', rotulo: tr('Finanças', 'Finance') },
  { chave: 'cliente', papel: 'cliente', email: 'jorge.almeida@veltra.example', nome: 'Jorge Almeida', cargo: 'Casa das Cores', rotulo: tr('Parceiro', 'Partner') },
]

export const PERSONA_PADRAO = PERSONAS[0]

export function personaPorEmail(email: string | undefined): Persona | undefined {
  return PERSONAS.find((p) => p.email === email)
}

export function personaPorChave(chave: string | null): Persona | undefined {
  return PERSONAS.find((p) => p.chave === chave)
}

export const NOME_PAPEL: Record<string, string> = {
  diretoria: tr('Diretoria', 'Leadership'), gerente_senior: tr('Gerente Sênior', 'Senior Manager'),
  gerente: tr('Gerente Regional', 'Regional Manager'), vendedor: tr('Vendedor', 'Sales rep'),
  controller: 'Controller', financas: tr('Finanças', 'Finance'), trade: 'Trade Marketing', rgm: 'RGM', pricing: 'Pricing',
  operacoes: tr('Operações', 'Operations'), supply: 'Supply Chain', cliente: tr('Cliente', 'Customer'),
  automatica: tr('Automática', 'Automatic'),
}

/** Vê tudo (sem filtro de linha): todos menos vendedor, gerente e cliente. */
export function veTudo(papel: Papel): boolean {
  return !['vendedor', 'gerente', 'cliente'].includes(papel)
}

const TODOS_INTERNOS: readonly Papel[] = ['diretoria', 'vendedor', 'controller']
const DIR_FIN: readonly Papel[] = ['diretoria', 'controller']
/** Quem cria e envia campanha: Trade Marketing e RGM (perfis ocultos na versão de portfólio). */
const CRIAM_CAMPANHA: readonly Papel[] = ['trade', 'rgm']

/**
 * Quem acessa cada rota interna (prefixo). A primeira regra que casa vale; rota sem regra fica fechada.
 * Versão de portfólio: só as telas do tour.
 */
export const ACESSO: readonly { prefixo: string; papeis: readonly Papel[] }[] = [
  // formulários de criação ficam fora da versão de portfólio (previsão congelada, decisão 5 do plano)
  { prefixo: '/verbas/acoes/nova', papeis: [] },
  { prefixo: '/verbas/campanhas/nova', papeis: [] },
  { prefixo: '/verbas/campanhas/historico', papeis: [] },
  { prefixo: '/simulador/comparar', papeis: [] },
  { prefixo: '/verbas/carteira', papeis: ['vendedor'] },
  { prefixo: '/verbas/campanhas', papeis: ['diretoria'] },
  { prefixo: '/verbas/acoes', papeis: TODOS_INTERNOS },
  { prefixo: '/verbas/roi', papeis: ['diretoria'] },
  { prefixo: '/verbas/vendedores', papeis: ['diretoria'] },
  { prefixo: '/verbas/prebates', papeis: DIR_FIN },
  { prefixo: '/evidencias', papeis: ['controller'] },
  { prefixo: '/gtn/cascata', papeis: ['controller'] },
  { prefixo: '/simulador', papeis: ['diretoria'] },
  { prefixo: '/auditoria/riscos', papeis: DIR_FIN },
  { prefixo: '/auditoria/anomalias', papeis: DIR_FIN },
  // o Vendedor chega pela carteira; a Diretoria abre a ficha a partir das tabelas de ROI, campanhas e auditoria
  { prefixo: '/clientes', papeis: ['vendedor', 'diretoria'] },
  { prefixo: '/pendencias', papeis: TODOS_INTERNOS },
  { prefixo: '/inicio', papeis: TODOS_INTERNOS },
]

/** Telas do Portal do Parceiro mantidas na versão de portfólio. */
const PARCEIRO = ['/parceiro', '/parceiro/metas', '/parceiro/beneficios']

export function podeAcessar(papel: Papel, caminho: string): boolean {
  const semBusca = caminho.split(/[?#]/)[0].replace(/\/$/, '') || '/'
  if (papel === 'cliente') return PARCEIRO.includes(semBusca)
  if (caminho.startsWith('/parceiro')) return false
  // Cliente 360: só o Resumo (/clientes/:codigo); as abas saíram
  if (/^\/clientes\/[^/]+\/.+/.test(semBusca)) return false
  const regra = ACESSO.find((r) => caminho.startsWith(r.prefixo))
  return regra ? regra.papeis.includes(papel) : false
}

/** Quem edita a régua de segmentos (6.6). */
export function editaSegmentos(papel: Papel): boolean {
  return papel === 'pricing' || papel === 'rgm'
}

/** Quem cria campanha: Trade Marketing e RGM (a etapa da própria área conta como aprovada no envio). */
export function criaCampanha(papel: Papel): boolean {
  return CRIAM_CAMPANHA.includes(papel)
}

/** Etapa da aprovação de campanha que o papel decide (mesma regra de app.p1_etapa_do_papel). */
export function etapaCampanhaDoPapel(papel: Papel): string | null {
  const mapa: Partial<Record<Papel, string>> = { trade: 'trade', rgm: 'rgm_pricing', pricing: 'rgm_pricing', controller: 'controller', diretoria: 'diretoria' }
  return mapa[papel] ?? null
}

/** Quem cria ação (6.9). */
export function criaAcao(papel: Papel): boolean {
  return papel === 'vendedor' || papel === 'gerente'
}
