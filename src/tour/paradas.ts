/**
 * Paradas do tour guiado da versão de portfólio.
 * Cada parada abre uma tela com uma persona e diz o número que importa ali. Os números foram
 * conferidos contra o banco local e o site estático (testes/portfolio-tour.mjs).
 * Os textos vêm nos dois idiomas (tr); em inglês, os números seguem o formato americano.
 */
import { tr } from '@/lib/idioma'

export type ChavePersona = 'diretoria' | 'controller' | 'vendedor' | 'cliente'

export interface ParadaTour {
  /** Passo do roteiro (1 a 6); várias paradas podem ser do mesmo passo. */
  passo: number
  persona: ChavePersona
  rota: string
  titulo: string
  /** Número em destaque no cartão. */
  numero: string
  texto: string
  porQue: string
  /** O que olhar ou clicar na tela. */
  olhe?: string
}

export const ROTULO_PERSONA: Record<ChavePersona, string> = {
  diretoria: tr('Diretoria (Marina)', 'Leadership (Marina)'),
  controller: tr('Finanças (Paulo)', 'Finance (Paulo, Controller)'),
  vendedor: tr('Vendedor (Rafael)', 'Sales rep (Rafael)'),
  cliente: tr('Parceiro (Casa das Cores)', 'Partner (Casa das Cores)'),
}

export const PARADAS: readonly ParadaTour[] = [
  {
    passo: 1, persona: 'diretoria', rota: '/inicio',
    titulo: tr('Muito dinheiro, medido pelo número errado', 'A lot of money, measured by the wrong number'),
    numero: tr('R$ 48,2 mi em verbas, 9,3% da receita bruta', 'R$ 48.2M in trade spend, 9.3% of gross revenue'),
    texto: tr(
      'De janeiro a outubro, a Veltra investiu R$ 48,2 mi em verbas para revendas. O retorno (ROI) que costuma ir para a apresentação é +88%, porque credita à verba toda venda acima do normal. Descontando o que só foi antecipado ou tirado de outro produto, o retorno real é +3%.',
      'From January to October, Veltra spent R$ 48.2M in trade spend with its customers. The return (ROI) that usually makes it into the slide deck is +88%, because it credits every sale above normal to the allowance. After removing what was only pulled forward or taken from another product, the real return is +3%.',
    ),
    porQue: tr(
      'Verba comercial é uma das maiores linhas entre a receita bruta e a líquida, e quase sempre é julgada pelo volume do período, não pelo volume novo.',
      'Trade spend is one of the largest lines between gross and net revenue, and it is almost always judged by total volume in the period, not by the incremental volume it created.',
    ),
    olhe: tr(
      'O cartão de ROI, no topo: +88% na conta simples (ROI ingênuo) contra +3% na conta líquida.',
      'The ROI card at the top: +88% in the simple math (naive ROI) versus +3% in the net math.',
    ),
  },
  {
    passo: 2, persona: 'diretoria', rota: '/verbas/roi',
    titulo: tr('ROI ingênuo contra ROI líquido', 'Naive ROI versus net ROI'),
    numero: tr('+88% vira +3%', '+88% becomes +3%'),
    texto: tr(
      'O ROI ingênuo conta toda a venda acima do normal como efeito da ação. O líquido tira a compra antecipada (que desfalca os meses seguintes) e a canibalização (venda que migrou de outro produto do mesmo cliente).',
      'Naive ROI counts every sale above normal as an effect of the action. Net ROI removes pull-forward (buying early, which drains the following months) and cannibalization (sales that moved over from another product of the same customer).',
    ),
    porQue: tr(
      'Com o número ingênuo, a empresa repete ações que destroem valor. A lista "Ações que destruíram valor" mostra quais.',
      'With the naive number, the company keeps repeating actions that destroy value. The "Actions that destroyed value" list shows which ones.',
    ),
    olhe: tr(
      'O total de ações que destruíram valor e, mais abaixo, o link "Abrir AC-00914".',
      'The count of actions that destroyed value and, further down, the "Open AC-00914" link.',
    ),
  },
  {
    passo: 2, persona: 'diretoria', rota: '/verbas/acoes/AC-00914',
    titulo: tr('Uma promoção que parecia ótima', 'A promotion that looked great'),
    numero: tr('+180% vira −20%', '+180% becomes −20%'),
    texto: tr(
      'A promoção de R$ 250 mil na Rede Cor Plena vendeu 112.000 L acima do normal. Desses, 56.000 L foram compra antecipada e 24.000 L saíram de outra linha: sobraram 32.000 L de venda nova, que não pagam a verba.',
      'The R$ 250K promotion at Rede Cor Plena sold 112,000 L above normal. Of that, 56,000 L was pull-forward and 24,000 L was taken from another product line. Only 32,000 L was truly new, not enough to pay back the R$ 250K.',
    ),
    porQue: tr(
      'É a conta que separa "vendeu mais" de "ganhou mais". Cada passo está aberto na tela, com a fórmula.',
      'This is the math that separates "sold more" from "earned more". Every step is shown on screen, with the formula.',
    ),
    olhe: tr('O botão "Como calculamos", no bloco de ROI.', 'The "How we calculate" button in the ROI block.'),
  },
  {
    passo: 3, persona: 'diretoria', rota: '/verbas/campanhas/q3-2026-rebate-volume?filtro=deadweight&painel=CL-0014',
    titulo: tr('Pagar pelo que viria de qualquer jeito', 'Paying for volume that would have sold anyway'),
    numero: tr('R$ 51,00 por litro novo', 'R$ 51.00 per incremental liter'),
    texto: tr(
      'No rebate de volume do 3º trimestre (desconto pago por bater meta), o Atacado Pampa recebeu R$ 91,8 mil e comprou só 1,2% a mais. 98,8% do volume viria mesmo sem a campanha (o chamado deadweight), então cada litro novo custou R$ 51,00.',
      'In the Q3 volume rebate (a discount paid for hitting a target), Atacado Pampa received R$ 91.8K and bought only 1.2% more. 98.8% of the volume would have been bought anyway (known as deadweight), so each incremental liter cost R$ 51.00.',
    ),
    porQue: tr(
      'Rebate por meta não se mede por ROI de promoção, e sim pelo custo de cada litro novo. Esse custo mostra onde a meta foi fácil demais.',
      'A target-based rebate is not measured by promotion ROI but by the cost of each incremental liter. That cost shows where the target was too easy.',
    ),
  },
  {
    passo: 3, persona: 'diretoria', rota: '/verbas/vendedores',
    titulo: tr('Não é gastar menos, é gastar onde volta', 'Not spending less, spending where it pays back'),
    numero: tr('−40,0% contra +80%', '−40.0% versus +80%'),
    texto: tr(
      'O vendedor Otávio usa 1,35 vez a verba média da equipe e tem ROI líquido de −40,0%. O vendedor Rafael usa menos verba e chega a +80%.',
      "Sales rep Otávio uses 1.35 times the team's average allowance and has a net ROI of −40.0%. Sales rep Rafael uses less allowance and reaches +80%.",
    ),
    porQue: tr(
      'A mesma política dá resultados opostos conforme quem a aplica. A conversa com o time muda de "quanto você gastou" para "quanto voltou".',
      'The same policy produces opposite results depending on who applies it. The conversation with the team shifts from "how much did you spend" to "how much came back".',
    ),
  },
  {
    passo: 4, persona: 'controller', rota: '/evidencias',
    titulo: tr('A mesma foto em duas lojas', 'The same photo at two stores'),
    numero: tr('R$ 12 mil retidos', 'R$ 12K on hold'),
    texto: tr(
      'Duas lojas Tinta Viva mandaram a mesma foto como comprovante de execução. A nota de confiança da loja de Sorocaba cai para 31/100 e o pagamento de R$ 12 mil fica retido até Finanças decidir.',
      "Two Tinta Viva stores sent the same photo as proof of execution. The Sorocaba store's confidence score drops to 31/100 and the R$ 12K payment stays on hold until the Controller decides.",
    ),
    porQue: tr(
      'Sem comprovante conferido, a verba é paga mesmo quando a ação não aconteceu.',
      'Without checked proof of execution, the allowance gets paid even when the action never happened.',
    ),
    olhe: tr('Abra a evidência de Tinta Viva Sorocaba.', 'Open the Tinta Viva Sorocaba evidence.'),
  },
  {
    passo: 4, persona: 'controller', rota: '/auditoria/anomalias/ANM-0001',
    titulo: tr('Foto tirada longe da loja', 'Photo taken far from the store'),
    numero: tr('83,2 km da loja, R$ 32 mil retidos', '83.2 km from the store, R$ 32K on hold'),
    texto: tr(
      'A foto da ação AC-08648 foi tirada em Franca; a loja fica em Ribeirão Preto. O caso entra na auditoria e o valor fica retido até a decisão.',
      'The photo for action AC-08648 was taken in Franca; the store is in Ribeirão Preto. The case goes to audit and the amount stays on hold until a decision is made.',
    ),
    porQue: tr(
      'A checagem de local só aparece para Finanças e Diretoria. O vendedor e o cliente não o veem, para não aprenderem a contorná-lo.',
      'The location check is only visible to Finance and Leadership. The sales rep and the customer do not see it, so they cannot learn to work around it.',
    ),
  },
  {
    passo: 4, persona: 'controller', rota: '/verbas/prebates?aba=encerrados&painel=AC-02054',
    titulo: tr('Adiantamento que precisa voltar', 'An advance that needs to come back'),
    numero: tr('R$ 112 mil a devolver', 'R$ 112K to recover'),
    texto: tr(
      'A Distribuidora Litoral Norte recebeu R$ 280 mil adiantados (o prebate, um adiantamento de rebate) e atingiu 60% da meta, o que justifica R$ 168 mil. A diferença, R$ 112 mil, deveria voltar. Como o contrato não tem cláusula de devolução, a volta depende de negociação, e Finanças marca se o dinheiro voltou.',
      'Distribuidora Litoral Norte received R$ 280K up front (the prebate, an advance on a rebate) and reached 60% of the target, which justifies R$ 168K. The difference, R$ 112K, should come back. Since the agreement has no clawback clause, recovery depends on negotiation, and the Controller records whether the money came back.',
    ),
    porQue: tr(
      'Adiantamento sem cláusula e sem cobrança vira desconto permanente. O caso é o argumento para exigir a cláusula em todo prebate.',
      'An advance with no clause and no collection becomes a permanent discount. This case is the argument for requiring the clause in every prebate.',
    ),
  },
  {
    passo: 5, persona: 'vendedor', rota: '/clientes/CL-0006',
    titulo: tr('O vendedor vê quanto falta para o cliente subir de nível', 'The sales rep sees how much the customer needs to move up a tier'),
    numero: tr('3.100 de 12.101 L comprados', '3,100 of 12,101 L purchased'),
    texto: tr(
      'A Casa das Cores sobe do nível Silver para o Gold quando a média de compra de 3 meses passa do piso Gold, de 10.001 L. Somando setembro e outubro, novembro precisa de 12.101 L. Já comprou 3.100 L, então faltam 9.001 L. No ritmo atual o mês fecha em 11.625 L, 476 L abaixo do necessário: é aí que o vendedor age.',
      'Casa das Cores needs 12,101 L in November to move up from Silver to Gold. It has bought 3,100 L; at the current pace it closes at 11,625 L, 476 L short. The rep sees exactly that gap, without margin or audit signals.',
    ),
    porQue: tr(
      'O vendedor recebe a próxima ação concreta, sem margem da indústria e sem os sinais de auditoria.',
      "The sales rep gets the next concrete action, without the manufacturer's margin and without the audit signals.",
    ),
  },
  {
    passo: 5, persona: 'cliente', rota: '/parceiro/metas',
    titulo: tr('E para o parceiro, no celular', 'And for the partner, on mobile'),
    numero: tr('Os mesmos 9.001 L, na tela do lojista', "The same 9,001 L, on the customer's screen"),
    texto: tr(
      'O lojista vê a mesma meta de 12.101 L com a conta dele: comprou 3.100 L, faltam 9.001 L, e o que ganha ao subir. Não vê margem, outros clientes nem a checagem de local.',
      'The customer sees the same 12,101 L target with their own numbers: bought 3,100 L, 9,001 L to go, and what they gain by moving up. They do not see margin, other customers or the location check.',
    ),
    porQue: tr(
      'O mesmo dado, com outra lente para quem está fora da empresa. O portal do parceiro foi pensado para o celular.',
      'The same data, through a different lens for people outside the company. The Partner Portal was designed for mobile.',
    ),
  },
  {
    passo: 6, persona: 'diretoria', rota: '/pendencias?painel=AC-02095',
    titulo: tr('A decisão sai da previsão', 'The decision comes from the forecast'),
    numero: tr('−95%, perda provável de R$ 171 mil', '−95%, likely loss of R$ 171K'),
    texto: tr(
      'O vendedor pediu R$ 180 mil de Co-Op de marketing (verba de divulgação dividida com o cliente) para o Home Center Vértice. A previsão do modelo dá −95% no cenário central, com toda a faixa abaixo de zero. A Diretoria devolve e sugere uma ação menor, que se paga.',
      'The sales rep requested R$ 180K of Co-Op Marketing (an advertising allowance shared with the customer) for Home Center Vértice. The model forecasts −95% in the base case, with the whole range below zero. Leadership sends it back and suggests a smaller action that pays for itself. Naive and net agree here (−94% vs −95%): this action loses money even before pull-forward is removed.',
    ),
    porQue: tr(
      'A previsão entra antes do dinheiro sair, no lugar de explicar o prejuízo depois.',
      'The forecast comes in before the money goes out, instead of explaining the loss afterward.',
    ),
    olhe: tr(
      'Clique em "Devolver", escreva o motivo e confirme. É uma das decisões simuladas desta demonstração.',
      'Click "Send back", write the reason and confirm. It is one of the simulated decisions in this demo.',
    ),
  },
]

/** Cartão final: a soma que nenhuma tela exibe sozinha (112 + 12 + 32). */
export const CASOS_FINAIS = [
  { rotulo: tr('Prebate da Litoral Norte a recuperar (sem cláusula)', 'Litoral Norte prebate to recover (no clawback clause)'), valor: 112 },
  { rotulo: tr('Foto repetida da Tinta Viva, retida', 'Tinta Viva duplicate photo, on hold'), valor: 12 },
  { rotulo: tr('Foto longe da loja (ANM-0001), retida', 'Photo taken far from the store (ANM-0001), on hold'), valor: 32 },
] as const

export const TOTAL_FINAL = CASOS_FINAIS.reduce((s, c) => s + c.valor, 0)
