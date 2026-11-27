/**
 * Paradas do tour guiado da versão de portfólio.
 * Cada parada abre uma tela com uma persona e diz o número que importa ali. Os números foram
 * conferidos contra o banco local e o site estático (testes/portfolio-tour.mjs).
 */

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
  diretoria: 'Diretoria (Marina)',
  controller: 'Finanças (Paulo)',
  vendedor: 'Vendedor (Rafael)',
  cliente: 'Parceiro (Casa das Cores)',
}

export const PARADAS: readonly ParadaTour[] = [
  {
    passo: 1, persona: 'diretoria', rota: '/inicio',
    titulo: 'Muito dinheiro, medido pelo número errado',
    numero: 'R$ 48,2 mi em verbas, 9,3% da receita bruta',
    texto: 'De janeiro a outubro, a Veltra investiu R$ 48,2 mi em verbas para revendas. O retorno (ROI) que costuma ir para a apresentação é +88%, porque credita à verba toda venda acima do normal. Descontando o que só foi antecipado ou tirado de outro produto, o retorno real é +3%.',
    porQue: 'Verba comercial é uma das maiores linhas entre a receita bruta e a líquida, e quase sempre é julgada pelo volume do período, não pelo volume novo.',
    olhe: 'O cartão de ROI, no topo: +88% na conta simples (ROI ingênuo) contra +3% na conta líquida.',
  },
  {
    passo: 2, persona: 'diretoria', rota: '/verbas/roi',
    titulo: 'ROI ingênuo contra ROI líquido',
    numero: '+88% vira +3%',
    texto: 'O ROI ingênuo conta toda a venda acima do normal como efeito da ação. O líquido tira a compra antecipada (que desfalca os meses seguintes) e a canibalização (venda que migrou de outro produto do mesmo cliente).',
    porQue: 'Com o número ingênuo, a empresa repete ações que destroem valor. A lista "Ações que destruíram valor" mostra quais.',
    olhe: 'O total de ações que destruíram valor e, mais abaixo, o link "Abrir AC-00914".',
  },
  {
    passo: 2, persona: 'diretoria', rota: '/verbas/acoes/AC-00914',
    titulo: 'Uma promoção que parecia ótima',
    numero: '+180% vira −20%',
    texto: 'A promoção de R$ 250 mil na Rede Cor Plena vendeu 112.000 L acima do normal. Desses, 56.000 L foram compra antecipada e 24.000 L saíram de outra linha: sobraram 32.000 L de venda nova, que não pagam a verba.',
    porQue: 'É a conta que separa "vendeu mais" de "ganhou mais". Cada passo está aberto na tela, com a fórmula.',
    olhe: 'O botão "Como calculamos", no bloco de ROI.',
  },
  {
    passo: 3, persona: 'diretoria', rota: '/verbas/campanhas/q3-2026-rebate-volume?filtro=deadweight&painel=CL-0014',
    titulo: 'Pagar pelo que viria de qualquer jeito',
    numero: 'R$ 51,00 por litro novo',
    texto: 'No rebate de volume do 3º trimestre (desconto pago por bater meta), o Atacado Pampa recebeu R$ 91,8 mil e comprou só 1,2% a mais. 98,8% do volume viria mesmo sem a campanha (o chamado deadweight), então cada litro novo custou R$ 51,00.',
    porQue: 'Rebate por meta não se mede por ROI de promoção, e sim pelo custo de cada litro novo. Esse custo mostra onde a meta foi fácil demais.',
  },
  {
    passo: 3, persona: 'diretoria', rota: '/verbas/vendedores',
    titulo: 'Não é gastar menos, é gastar onde volta',
    numero: '−40,0% contra +80%',
    texto: 'O vendedor Otávio usa 1,35 vez a verba média da equipe e tem ROI líquido de −40,0%. O vendedor Rafael usa menos verba e chega a +80%.',
    porQue: 'A mesma política dá resultados opostos conforme quem a aplica. A conversa com o time muda de "quanto você gastou" para "quanto voltou".',
  },
  {
    passo: 4, persona: 'controller', rota: '/evidencias',
    titulo: 'A mesma foto em duas lojas',
    numero: 'R$ 12 mil retidos',
    texto: 'Duas lojas Tinta Viva mandaram a mesma foto como comprovante de execução. A nota de confiança da loja de Sorocaba cai para 31/100 e o pagamento de R$ 12 mil fica retido até Finanças decidir.',
    porQue: 'Sem comprovante conferido, a verba é paga mesmo quando a ação não aconteceu.',
    olhe: 'Abra a evidência de Tinta Viva Sorocaba.',
  },
  {
    passo: 4, persona: 'controller', rota: '/auditoria/anomalias/ANM-0001',
    titulo: 'Foto tirada longe da loja',
    numero: '83,2 km da loja, R$ 32 mil retidos',
    texto: 'A foto da ação AC-08648 foi tirada em Franca; a loja fica em Ribeirão Preto. O caso entra na auditoria e o valor fica retido até a decisão.',
    porQue: 'A checagem de local só aparece para Finanças e Diretoria. O vendedor e o cliente não o veem, para não aprenderem a contorná-lo.',
  },
  {
    passo: 4, persona: 'controller', rota: '/verbas/prebates?aba=encerrados&painel=AC-02054',
    titulo: 'Adiantamento que precisa voltar',
    numero: 'R$ 112 mil a devolver',
    texto: 'A Distribuidora Litoral Norte recebeu R$ 280 mil adiantados (o prebate, um adiantamento de rebate) e atingiu 60% da meta, o que justifica R$ 168 mil. A diferença, R$ 112 mil, deveria voltar. Como o contrato não tem cláusula de devolução, a volta depende de negociação, e Finanças marca se o dinheiro voltou.',
    porQue: 'Adiantamento sem cláusula e sem cobrança vira desconto permanente. O caso é o argumento para exigir a cláusula em todo prebate.',
  },
  {
    passo: 5, persona: 'vendedor', rota: '/clientes/CL-0006',
    titulo: 'O vendedor vê quanto falta para o cliente subir de nível',
    numero: '3.100 de 12.101 L comprados',
    texto: 'A Casa das Cores sobe do nível Silver para o Gold quando a média de compra de 3 meses passa do piso Gold, de 10.001 L. Somando setembro e outubro, novembro precisa de 12.101 L. Já comprou 3.100 L, então faltam 9.001 L. No ritmo atual o mês fecha em 11.625 L, 476 L abaixo do necessário: é aí que o vendedor age.',
    porQue: 'O vendedor recebe a próxima ação concreta, sem margem da indústria e sem os sinais de auditoria.',
  },
  {
    passo: 5, persona: 'cliente', rota: '/parceiro/metas',
    titulo: 'E para o parceiro, no celular',
    numero: 'Os mesmos 9.001 L, na tela do lojista',
    texto: 'O lojista vê a mesma meta de 12.101 L com a conta dele: comprou 3.100 L, faltam 9.001 L, e o que ganha ao subir. Não vê margem, outros clientes nem a checagem de local.',
    porQue: 'O mesmo dado, com outra lente para quem está fora da empresa. O portal do parceiro foi pensado para o celular.',
  },
  {
    passo: 6, persona: 'diretoria', rota: '/pendencias?painel=AC-02095',
    titulo: 'A decisão sai da previsão',
    numero: '−95%, perda provável de R$ 171 mil',
    texto: 'O vendedor pediu R$ 180 mil de Co-Op de marketing (verba de divulgação dividida com o cliente) para o Home Center Vértice. A previsão do modelo dá −95% no cenário central, com toda a faixa abaixo de zero. A Diretoria devolve e sugere uma ação menor, que se paga.',
    porQue: 'A previsão entra antes do dinheiro sair, no lugar de explicar o prejuízo depois.',
    olhe: 'Clique em "Devolver", escreva o motivo e confirme. É uma das decisões simuladas desta demonstração.',
  },
]

/** Cartão final: a soma que nenhuma tela exibe sozinha (112 + 12 + 32). */
export const CASOS_FINAIS = [
  { rotulo: 'Prebate da Litoral Norte a recuperar (sem cláusula)', valor: 112 },
  { rotulo: 'Foto repetida da Tinta Viva, retida', valor: 12 },
  { rotulo: 'Foto longe da loja (ANM-0001), retida', valor: 32 },
] as const

export const TOTAL_FINAL = CASOS_FINAIS.reduce((s, c) => s + c.valor, 0)
