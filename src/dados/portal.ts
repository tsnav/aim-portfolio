/**
 * Leituras do Portal do Cliente: só o schema `portal` (views restritas ao cliente logado).
 * P1: a saída é sempre a nota de crédito (NC); o contrato de Co-Op e Display vira saldo de marketing e imagem;
 * solicitações só de entrega (OTIF) e proteção de preço. O portal nunca mostra sinal de geotag nem distância.
 */
import { portal, exigir } from '@/lib/supabase'
import { mesCurto } from '@/lib/formato'
import { tr } from '@/lib/idioma'
import type { Tom } from '@/componentes/base'
import { useConsulta } from './consulta'

export interface MeuCadastro { id: number; codigo: string; nome_fantasia: string; cidade: string; uf: string; flag_tinting: boolean }
export interface MeuSegmento {
  mm3: number; segmento: string; segmento_nome: string; status: string; desconto_base: number; prazo_dias: number
  multiplicador_rebate: number; proximo_segmento: string | null; proximo_nome: string | null; piso_proximo: number | null
  desconto_base_proximo: number | null; prazo_proximo: number | null; multiplicador_proximo: number | null
}
export interface MeuVolume { mes: string; litros: number; litros_premium: number | null }
export interface MinhaCampanha {
  codigo: string; nome: string; inicio: string; fim: string; metrica: string; status: string; segmento_congelado: string
  taxa_efetiva: number; meta_litros: number; realizado_litros: number; litros_liquidos: number | null; atingiu: boolean | null; valor_verba: number | null
}
export interface MeuBeneficio {
  codigo: string; tipo_verba: string; tipo_nome: string; competencia: string; validade: string
  valor: number; disponivel: number; comprometido: number; nc_emitida: number
}
export interface MeuIndicador { trimestre: string; codigo: string; ordem: number; nome: string; meta: string; desconto: number; atingido: boolean }
export interface MinhaPolitica { trimestre: string; segmento: string; desconto_base: number; desconto_extras: number; desconto_total: number }
export interface MinhaMaquina { id: number; codigo: string; modalidade: string; modelo: string; aluguel_referencia: number; meta_mensal: number; status: string }
export interface MinhaMaquinaMes { mes: string; meta: number; compra: number; atingimento: number; pct_parcela: number; valor_parcela_base: number; valor_pago_industria: number; valor_pago_cliente: number }
export interface MinhaAcao {
  id: number; codigo: string; tipo_verba: string; objetivo: string; valor: number; inicio: string; fim: string; status: string
  nc_numero: string | null; nc_emissao: string | null
}
export interface MinhaEvidencia { id: number; acao_id: number; item: string; enviado_por: string; arquivo_path: string | null; enviada_em: string | null; status: string }
export interface MinhaSolicitacao {
  id: number; codigo: string; tipo_verba: string; valor_solicitado: number; valor_aceito: number; status: string; aberto_em: string; fechado_em: string | null
  contestacao_ate: string | null; contestado_em: string | null; nc_numero: string | null; nc_emissao: string | null; nc_valor: number | null
}
/** Trimestre do contrato de Co-Op e Display: bateu a meta, pct do faturado vira saldo de marketing e imagem até a validade. */
export interface MeuContrato {
  trimestre: string; inicio: string; fim: string; meta_litros: number; realizado_litros: number; atingiu: boolean | null
  pct: number; saldo: number; validade: string; status: 'em_apuracao' | 'nao_atingiu' | 'disponivel' | 'utilizado' | 'vencido'
}
export interface MinhaNotaCredito { numero: string; emissao: string; valor: number; item: string; tipo_verba: string; tipo_nome: string; competencia: string }
export interface TipoPortal { codigo: string; nome: string; evidencias: { item: string; quem: string }[] }

export interface DadosParceiro {
  cadastro: MeuCadastro | null
  segmento: MeuSegmento | null
  volumes: MeuVolume[]
  campanhas: MinhaCampanha[]
  beneficios: MeuBeneficio[]
  indicadores: MeuIndicador[]
  politica: MinhaPolitica[]
  maquina: MinhaMaquina | null
  maquinaMes: MinhaMaquinaMes[]
  acoes: MinhaAcao[]
  evidencias: MinhaEvidencia[]
  solicitacoes: MinhaSolicitacao[]
  tipos: TipoPortal[]
  contratos: MeuContrato[]
  notas: MinhaNotaCredito[]
}

export async function buscarParceiro(): Promise<DadosParceiro> {
  const [cadastro, segmento, volumes, campanhas, beneficios, indicadores, politica, maquina, maquinaMes, acoes, evidencias, solicitacoes, tipos, contratos, notas] = await Promise.all([
    portal.from('meu_cadastro').select('id, codigo, nome_fantasia, cidade, uf, flag_tinting').maybeSingle(),
    portal.from('meu_segmento').select('*').maybeSingle(),
    portal.from('meu_volume_mensal').select('*').order('mes'),
    portal.from('minhas_campanhas').select('*').order('inicio', { ascending: false }),
    portal.from('meus_beneficios').select('*').order('competencia', { ascending: false }),
    portal.from('meus_indicadores').select('*').order('ordem'),
    portal.from('minha_politica').select('*').order('trimestre', { ascending: false }),
    portal.from('minha_maquina').select('id, codigo, modalidade, modelo, aluguel_referencia, meta_mensal, status').maybeSingle(),
    portal.from('minha_maquina_mes').select('mes, meta, compra, atingimento, pct_parcela, valor_parcela_base, valor_pago_industria, valor_pago_cliente').order('mes'),
    portal.from('minhas_acoes').select('*').order('fim', { ascending: false }),
    portal.from('minhas_evidencias').select('*'),
    portal.from('minhas_solicitacoes').select('*').order('aberto_em', { ascending: false }),
    portal.from('tipos_verba').select('codigo, nome, evidencias'),
    portal.from('meus_contratos').select('*').order('inicio', { ascending: false }),
    portal.from('minhas_notas_credito').select('*').order('emissao', { ascending: false }),
  ])
  return {
    cadastro: exigir(cadastro), segmento: exigir(segmento), volumes: exigir(volumes), campanhas: exigir(campanhas),
    beneficios: exigir(beneficios), indicadores: exigir(indicadores), politica: exigir(politica), maquina: exigir(maquina),
    maquinaMes: exigir(maquinaMes), acoes: exigir(acoes), evidencias: exigir(evidencias), solicitacoes: exigir(solicitacoes), tipos: exigir(tipos),
    contratos: exigir(contratos), notas: exigir(notas),
  }
}

export function useParceiro() {
  return useConsulta(['parceiro'], buscarParceiro)
}

/** Ações do cliente que pedem evidência dele (fluxo 5.d). */
export function pendentesDeEvidencia(d: DadosParceiro): { acao: MinhaAcao; itens: MinhaEvidencia[] }[] {
  return d.acoes
    .map((acao) => ({ acao, itens: d.evidencias.filter((e) => e.acao_id === acao.id && e.enviado_por === 'C' && ['pendente', 'ajuste'].includes(e.status)) }))
    .filter((x) => x.itens.length > 0 && ['aguardando_evidencia', 'aprovada', 'em_aprovacao'].includes(x.acao.status))
}

/** Nota de crédito emitida para a ação (pelo código do item extraído). */
export function notaDaAcao(d: DadosParceiro, codigo: string): MinhaNotaCredito | undefined {
  return d.notas.find((n) => n.item === codigo)
}

/** Conta do segmento em linguagem de parceiro: set + out + nov > 3 × piso. */
export function subidaParceiro(d: DadosParceiro): { necessario: number; comprado: number; faltam: number } | null {
  const s = d.segmento
  if (!s?.piso_proximo) return null
  const litrosDe = (mes: string) => Number(d.volumes.find((v) => v.mes === mes)?.litros ?? 0)
  const necessario = Math.floor(3 * (Number(s.piso_proximo) - 1) - litrosDe('2026-09-01') - litrosDe('2026-10-01')) + 1
  const comprado = litrosDe('2026-11-01')
  return { necessario, comprado, faltam: Math.max(0, necessario - comprado) }
}

/** Nomes dos tipos em linguagem de parceiro (sem jargão interno de trade). */
export const NOME_PARCEIRO: Record<string, string> = {
  REBATE: tr('Bônus de volume', 'Volume bonus'), PREBATE: tr('Bônus antecipado', 'Advance bonus'),
  LISTING: tr('Entrada de produto na gôndola', 'New product on the shelf'), NSO: tr('Apoio a loja nova', 'New store support'),
  VOLUME_GROWTH: tr('Bônus de crescimento', 'Growth bonus'), COOP: tr('Apoio de divulgação', 'Advertising support'),
  DATA_SUBSCRIPTION: tr('Envio de dados de venda', 'Sales data sharing'), MARKDOWN: tr('Apoio a remarcação de preço', 'Markdown support'),
  PROMO_ALLOWANCE: tr('Apoio a promoção', 'Promotion support'), DISPLAY: tr('Exposição na loja', 'In-store display'),
  PRICE_PROTECTION: tr('Proteção de preço', 'Price protection'), OTIF: tr('Entrega atrasada ou incompleta', 'Late or incomplete delivery'),
}

/** Número curto a partir do código interno: AC-0123 → "nº 0123". */
export function numeroCurto(codigo: string): string {
  const numero = codigo.split('-')[1] ?? codigo
  return tr(`nº ${numero}`, `#${numero}`)
}

/** Ação de verba no portal: "ação nº 0123". */
export function numeroAcao(codigo: string): string {
  return tr(`ação ${numeroCurto(codigo)}`, `action ${numeroCurto(codigo)}`)
}

/** Solicitação (claim) no portal: "solicitação nº 0994". */
export function numeroSolicitacao(codigo: string): string {
  return tr(`solicitação ${numeroCurto(codigo)}`, `request ${numeroCurto(codigo)}`)
}

/** Situação da ação em linguagem de parceiro: a saída é o crédito (nota de crédito), nunca "pago". */
export const SITUACAO_SIMPLES: Record<string, string> = {
  em_aprovacao: tr('Em aprovação', 'In approval'), aprovada: tr('Aprovada, em execução', 'Approved, in progress'),
  aguardando_evidencia: tr('Aguardando sua evidência', 'Waiting for your evidence'),
  evidencia_em_analise: tr('Em análise', 'Under review'), em_auditoria: tr('Em análise', 'Under review'),
  liberada: tr('Aprovada, crédito em preparação', 'Approved, credit being prepared'),
  extraida: tr('Aprovada, crédito em preparação', 'Approved, credit being prepared'), nc_emitida: tr('Crédito emitido', 'Credit issued'),
  roi_em_apuracao: tr('Crédito emitido', 'Credit issued'), roi_fechado: tr('Crédito emitido', 'Credit issued'),
  reprovada: tr('Não aprovada', 'Not approved'), cancelada: tr('Cancelada', 'Canceled'),
}

/** Ação que ainda vai virar crédito. */
export const ACAO_EM_ANDAMENTO = ['em_aprovacao', 'aprovada', 'aguardando_evidencia', 'evidencia_em_analise', 'em_auditoria', 'liberada', 'extraida']

/** Nomes dos indicadores em linguagem de parceiro (o banco guarda o nome interno). */
export const NOME_INDICADOR: Record<string, string> = {
  MIX: tr('Mix de linhas Premium', 'Premium line mix'), CRESCIMENTO: tr('Crescimento sobre o ano passado', 'Growth over last year'),
  PONTUALIDADE: tr('Pagamentos em dia', 'On-time payments'), SELLOUT_TINTO: tr('Envio de vendas e uso da máquina', 'Sales data and machine use'),
}

/**
 * Referência da Pontualidade: vem da base do financeiro, pelos títulos que venceram nos meses do trimestre.
 * 2026T3 → "títulos com vencimento de jul a set/2026".
 */
export function referenciaPontualidade(trimestre: string): string {
  const ano = trimestre.slice(0, 4)
  const q = Number(trimestre.slice(-1))
  const mes = (m: number) => mesCurto(`${ano}-${String(m).padStart(2, '0')}-01`)
  return tr(`títulos com vencimento de ${mes(q * 3 - 2)} a ${mes(q * 3)}/${ano}`, `invoices due from ${mes(q * 3 - 2)} to ${mes(q * 3)} ${ano}`)
}

/** Situação da solicitação (entrega e proteção de preço) em linguagem de parceiro. */
const STATUS_SOLICITACAO: Record<string, { rotulo: string; tom: Tom }> = {
  aberto: { rotulo: tr('Recebida, em conferência', 'Received, being checked'), tom: 'info' },
  em_analise: { rotulo: tr('Em análise', 'Under review'), tom: 'info' },
  aguardando_cliente: { rotulo: tr('Precisamos de um documento seu', 'We need a document from you'), tom: 'atencao' },
  contestado: { rotulo: tr('Sua contestação está em análise', 'Your appeal is under review'), tom: 'info' },
  em_aprovacao: { rotulo: tr('Em aprovação', 'In approval'), tom: 'info' },
  aprovado: { rotulo: tr('Aprovada, crédito em preparação', 'Approved, credit being prepared'), tom: 'ok' },
  liberado: { rotulo: tr('Aprovada, crédito em preparação', 'Approved, credit being prepared'), tom: 'ok' },
  extraido: { rotulo: tr('Aprovada, crédito em preparação', 'Approved, credit being prepared'), tom: 'ok' },
  nc_emitida: { rotulo: tr('Crédito emitido', 'Credit issued'), tom: 'ok' },
  recusado: { rotulo: tr('Não aprovada', 'Not approved'), tom: 'critico' },
}

export function statusSolicitacaoParceiro(s: string): { rotulo: string; tom: Tom } {
  return STATUS_SOLICITACAO[s] ?? { rotulo: tr('Em andamento', 'In progress'), tom: 'info' }
}

/** Solicitação ainda sem decisão. */
export const SOLICITACAO_ATIVA = ['aberto', 'em_analise', 'aguardando_cliente', 'contestado', 'em_aprovacao']
/** Solicitação aceita (com valor aprovado). */
export const SOLICITACAO_ACEITA = ['aprovado', 'liberado', 'extraido', 'nc_emitida']

/** Motivos que o parceiro pode abrir pelo portal: só entrega (OTIF) e proteção de preço. */
export const MOTIVOS_PARCEIRO = [
  {
    tipo: 'OTIF', rotulo: tr('Entrega atrasada ou incompleta', 'Late or incomplete delivery'),
    texto: tr('O pedido chegou fora do prazo ou faltando itens.', 'The order arrived late or with missing items.'),
    prazo: tr('da entrega', 'from delivery'),
  },
  {
    tipo: 'PRICE_PROTECTION', rotulo: tr('Mudança de preço com estoque na loja', 'Price change with stock in the store'),
    texto: tr('O preço baixou e você tinha produto comprado pelo preço antigo.', 'The price dropped and you had product bought at the old price.'),
    prazo: tr('da mudança de preço', 'from the price change'),
  },
] as const

/** Prazo para pedir, igual ao parâmetro claim_prazo_prova_dias do banco (fn_f5_abrir_solicitacao recusa depois disso). */
export const DIAS_PROVA = 30

/**
 * Nome do item de evidência em linguagem de parceiro. A leitura da localização da foto é controle interno
 * e não aparece no portal (decisão 6 de 09/11): o item de Display vira "Foto da exposição com data".
 */
export function itemParceiro(item: string): string {
  return /geoloc/i.test(item) ? tr('Foto da exposição com data', 'Dated photo of the display') : item
}

/** Benefício (Co-Op ou Display) que nasceu do trimestre do contrato: mesma validade. */
export function beneficioDoContrato(d: DadosParceiro, c: MeuContrato): MeuBeneficio | undefined {
  return d.beneficios.find((b) => ['COOP', 'DISPLAY'].includes(b.tipo_verba) && b.validade === c.validade)
}

/** O que o parceiro comprova ao usar o saldo de marketing e imagem (itens dele em Co-Op e Display). */
export function comprovacaoContrato(d: DadosParceiro): string[] {
  const itens = d.tipos.filter((t) => ['COOP', 'DISPLAY'].includes(t.codigo))
    .flatMap((t) => (t.evidencias ?? []).filter((e) => e.quem === 'C').map((e) => itemParceiro(e.item)))
  return [...new Set(itens)]
}

/** Meses de validade do saldo depois do fim do trimestre (fim → validade do contrato). */
export function mesesDeValidade(c: MeuContrato): number {
  const [af, mf] = c.fim.split('-').map(Number)
  const [av, mv] = c.validade.split('-').map(Number)
  return (av - af) * 12 + (mv - mf)
}

/**
 * Atingimento da máquina para exibir no portal: corta em vez de arredondar, como a faixa faz.
 * Ex.: 99,76% aparece como 99% (faixa de 75%), e não como 100%, que daria a impressão de aluguel todo devolvido.
 */
export function atingimentoExibido(atingimento: number | string): number {
  return Math.floor(Number(atingimento) * 100 + 1e-9) / 100
}
