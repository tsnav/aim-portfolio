/**
 * Dicionário das frases dos dados gravados em inglês (ver dadosEn.ts). TEXTOS_EN: frase exata em
 * português → inglês. MODELOS_EN: frase com lacunas (números, nomes) → função que monta o inglês.
 * Nomes de pessoas, lojas, produtos e segmentos (Gold, Silver) não entram: ficam como estão.
 */

/* ---------------------------------------------------------------- auxiliares */

const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Números escritos em português dentro de uma frase passam para o formato americano:
 * "1.668" → "1,668", "12,5" → "12.5", "R$ 420 mil" → "R$ 420K", "R$ 1,2 mi" → "R$ 1.2M".
 * Decimal já escrito com ponto ("3.0%") fica igual, porque o ponto só é lido como milhar antes de 3 dígitos.
 */
export function numerosEn(texto: string): string {
  return texto
    .replace(/\d+(?:\.\d{3})*(?:,\d+)?/g, (n) => n.replace(/\./g, '#').replace(/,/g, '.').replace(/#/g, ','))
    .replace(/(\d) mil\b/g, '$1K')
    .replace(/(\d) mi\b/g, '$1M')
}

/** Data em português para o inglês: "27/10" → "Oct 27"; "19/11/2026" → "Nov 19, 2026". */
function dataEn(data: string): string {
  const [dia, mes, ano] = data.split('/')
  const nome = MESES_EN[Number(mes) - 1]
  if (!nome) return data
  return ano ? `${nome} ${Number(dia)}, ${ano}` : `${nome} ${Number(dia)}`
}

/** Campanhas com nome fixo (as de rebate trimestral seguem o modelo abaixo). */
const CAMPANHAS_EN: Record<string, string> = {
  'Campanha Q4 Volume Premium': 'Q4 Volume Premium Campaign',
  'Contrato de Co-Op e Display 2025': 'Co-Op & Display Agreement 2025',
  'Contrato de Co-Op e Display 2026': 'Co-Op & Display Agreement 2026',
}

const MODELO_REBATE_TRI = /^Rebate de Volume (\d)º tri (\d{4})$/

/** Nome de campanha em inglês: "Rebate de Volume 1º tri 2024" → "Q1 2024 Volume Rebate". */
function campanhaEn(nome: string): string {
  const fixo = CAMPANHAS_EN[nome]
  if (fixo) return fixo
  const m = MODELO_REBATE_TRI.exec(nome)
  return m ? `Q${m[1]} ${m[2]} Volume Rebate` : nome
}

/** Nomes das campanhas de rebate trimestral de 2024 a 2027, também como frase exata (campo `nome`). */
const REBATES_TRIMESTRAIS: Record<string, string> = Object.fromEntries(
  [2024, 2025, 2026, 2027].flatMap((ano) => [1, 2, 3, 4].map((tri) => {
    const pt = `Rebate de Volume ${tri}º tri ${ano}`
    return [pt, campanhaEn(pt)] as const
  })),
)

/** Documentos de evidência (campo `item`), também usados dentro de "Evidência enviada: ...". */
const ITENS_EN: Record<string, string> = {
  'Alvará e fotos': 'Business permit and photos',
  'Apuração': 'Settlement',
  'Apuração de volume': 'Volume settlement',
  'Arquivo de sell-out entregue': 'Sell-out file delivered',
  'Comprovante de entrega fora do prazo ou incompleta': 'Proof of late or incomplete delivery',
  'Contrato com cláusula de devolução': 'Agreement with clawback clause',
  'Encarte': 'Circular ad',
  'Extrato de pontos e resgates do período': 'Points and redemptions statement for the period',
  'Foto da exposição com data': 'Dated photo of the display',
  'Inventário na data da mudança de preço': 'Inventory on the date of the price change',
  'Nota da mídia': 'Media invoice',
  'Pedido inicial': 'Initial order',
  'Peça da campanha': 'Campaign creative',
  'Planograma ou foto do SKU': 'Planogram or SKU photo',
  'Preço e estoque antes e depois': 'Price and inventory before and after',
  'Pré-aprovação da peça': 'Creative pre-approval',
  'Sell-out': 'Sell-out',
}

/** Frase exata quando houver; senão, a própria frase (usada dentro dos modelos). */
function frase(texto: string): string {
  return TEXTOS_EN[texto] ?? texto
}

/* ---------------------------------------------------------------- frases exatas */

export const TEXTOS_EN: Record<string, string> = {
  // campanhas
  ...CAMPANHAS_EN,
  ...REBATES_TRIMESTRAIS,
  // canal
  'Distribuição': 'Distribution',
  'Grandes redes': 'Large chains',
  'Varejo': 'Retail',
  // cargo
  'Diretora Comercial': 'Commercial Director',
  'Vendedor': 'Sales rep',
  // descricao (lançamentos da carteira e regras de campanha)
  'Crédito na carteira': 'Wallet credit',
  'Nota de crédito emitida': 'Credit note issued',
  'Reserva no envio da ação': 'Reserved when the action was submitted',
  'Rebate trimestral de 3% sobre o faturado para quem bater a meta de litros do 1º tri de 2027.':
    'Quarterly 3% rebate on invoiced sales for customers who hit the Q1 2027 liters target.',
  // etapa_rotulo
  'Diretoria Comercial': 'Commercial Leadership',
  'Operações (ciência)': 'Operations (notified)',
  'RGM ou Pricing': 'RGM or Pricing',
  // item
  ...ITENS_EN,
  // motivo
  'A foto está escura e não dá para ver o produto. Tire outra com mais luz.':
    'The photo is too dark to see the product. Take another one with more light.',
  'A foto não mostra a data. Envie outra em que a data apareça.':
    'The photo does not show the date. Send another one where the date is visible.',
  'Decisão registrada na demonstração.': 'Decision recorded in the demo.',
  'Evidência inválida confirmada; a ação foi cancelada antes do pagamento e o valor não saiu.':
    'Invalid proof of execution confirmed; the action was canceled before payment and no money was paid out.',
  'Fora do histórico do cliente.': "Outside the customer's history.",
  'Foto não comprova a execução na loja.': 'The photo does not prove execution in the store.',
  'Não dá para identificar a loja na foto. Inclua a fachada ou a placa da loja.':
    "The store can't be identified in the photo. Include the storefront or the store sign.",
  'O arquivo está incompleto. Envie o documento com todas as páginas.':
    'The file is incomplete. Send the document with all pages.',
  'O material de ponto de venda não aparece na foto. Envie uma foto mais aberta da gôndola.':
    'The point-of-sale material is not visible in the photo. Send a wider shot of the shelf.',
  'O período do documento não bate com o da ação. Envie o do período certo.':
    "The document's period does not match the action's. Send the one for the correct period.",
  'Valor 3,5 vezes a margem da linha no período, fora do histórico. Refazer com um valor que se pague.':
    "Amount is 3.5 times the line's margin for the period, outside the history. Resubmit with an amount that pays for itself.",
  // objetivo
  'Adiantamento contra meta de volume': 'Advance against a volume target',
  'Apoio à abertura de loja': 'Store opening support',
  'Apoio à reforma e reabertura de loja': 'Store renovation and reopening support',
  'Assinatura mensal de sell-out por loja': 'Monthly sell-out subscription by store',
  'Campanha de mídia cooperada de fim de ano (2% do faturamento anual)':
    'Year-end co-op media campaign (2% of annual revenue)',
  'Encarte com preço promocional da linha Velatto Acrílico Premium em novembro':
    'Circular ad with promotional pricing for the Velatto Acrílico Premium line in November',
  'Encarte e preço promocional': 'Circular ad and promotional pricing',
  'Encarte institucional da rede': "Chain's corporate circular ad",
  'Entrada de SKUs no sortimento': 'New SKUs added to the assortment',
  'Ilha de produtos e ponta de gôndola na entrada da loja': 'Product island and endcap at the store entrance',
  'Mídia cooperada': 'Co-op media',
  'Ponta de gôndola da linha Velatto Acrílico Premium em novembro': 'Endcap for the Velatto Acrílico Premium line in November',
  'Ponta de gôndola da linha Velatto em novembro': 'Endcap for the Velatto line in November',
  'Ponta de gôndola e merchandising': 'Endcap and merchandising',
  'Remarcação de preço com sell-out': 'Markdown backed by sell-out',
  // qualidade (traduzida na exibição, com traduzirRotulo)
  'Econômica': 'Economy',
  // status, status_rotulo e status_segmento (este traduzido na exibição, com traduzirRotulo)
  'Estável': 'Stable',
  'Apurada': 'Settled',
  'Ativa': 'Active',
  'Em aprovação': 'In approval',
  'Encerrada': 'Closed',
  'Em risco': 'At risk',
  'Travado por adimplência': 'Blocked by overdue payments',
  // texto (histórico e regras de auditoria)
  'Ação aprovada': 'Action approved',
  'Clawback com saldo há mais de 60 dias, sem devolução': 'Clawback balance open for more than 60 days, not repaid',
  'Compra de base ÷ uso abaixo de 0,90 por 2 meses': 'Base purchases ÷ usage below 0.90 for 2 months',
  'Controller marcou: não devolvido': 'Controller recorded: not repaid',
  'Evidência aceita': 'Evidence accepted',
  'Evidência recusada por fraude na Central de Evidências': 'Evidence rejected as fraud in the Evidence Center',
  'Foto da evidência tirada a mais de 5 km da loja ou fora da janela da ação':
    'Evidence photo taken more than 5 km from the store or outside the action window',
  'Foto gêmea de outra ação e nota abaixo de 50': "Photo duplicates another action's photo and score below 50",
  'Litros do mês seguinte mais de 10% abaixo do mesmo mês do ano anterior':
    "Next month's liters more than 10% below the same month last year",
  // tipo_loja
  'Atacado': 'Wholesale',
  'Distribuidor': 'Distributor',
  'Franquia': 'Franchise',
  'Grande varejo': 'Big-box retail',
  'Loja de tintas': 'Paint store',
  'Material de construção': 'Building materials',
  'Rede associativa': 'Retail cooperative',
  // tipo_nome
  'Co-Op de marketing': 'Co-Op Marketing',
  'Compensação por entrega (OTIF)': 'OTIF Compensation',
  'Compra de dados de venda': 'Data Subscription',
  'Entrada de produto': 'Listing/Slotting',
  'Inauguração de loja': 'New Store Opening',
  'Ponto extra e exposição': 'Display & Merchandising',
  'Proteção de preço': 'Price Protection',
  'Remarcação de preço': 'Markdowns',
  'Verba de promoção': 'Promotional Allowance',

  // cenário do Simulador aberto pela aprovação do Co-Op (campo nome)
  'Co-Op na Vértice de R$ 180 mil': 'Co-Op at Vértice, R$ 180K',

  // regiões (campo regiao e nome da tabela de regiões); São Paulo fica igual
  'Centro-Oeste e Norte': 'Center-West & North',
  'Nordeste': 'Northeast',
  'Sudeste Leste (RJ, MG, ES)': 'Southeast East (RJ, MG, ES)',
  'Sul': 'South',
}

/* ---------------------------------------------------------------- modelos com lacunas */

type Modelo = readonly [RegExp, (m: RegExpExecArray) => string]

export const MODELOS_EN: readonly Modelo[] = [
  // campanhas e descrições de campanha
  [MODELO_REBATE_TRI, (m) => campanhaEn(m[0])],
  [/^(.+): taxa base de ([\d.,]+)% sobre o faturado de quem bater a meta\.$/,
    (m) => `${campanhaEn(m[1])}: base rate of ${numerosEn(m[2])}% on invoiced sales for customers who hit the target.`],
  [/^Rebate apurado do (.+)$/, (m) => `Settled rebate from ${campanhaEn(m[1])}`],
  [/^Abertura da loja (.+)$/, (m) => `Opening of the ${m[1]} store`],
  [/^Estorno da reserva (AC-\d+)$/, (m) => `Reservation reversal for ${m[1]}`],
  [/^(\d+) de (\d+) meses$/, (m) => `${m[1]} of ${m[2]} months`],
  // motivos
  [/^foto a ([\d,]+) km da loja$/, (m) => `photo taken ${numerosEn(m[1])} km from the store`],
  [/^Recebemos seu pedido de compensação pela entrega de (\d{2}\/\d{2}) que chegou incompleta\. Para seguir, envie o comprovante de entrega com a divergência anotada até (\d{2}\/\d{2}\/\d{4})\.$/,
    (m) => `We received your compensation claim for the ${dataEn(m[1])} delivery, which arrived incomplete. To proceed, send the proof of delivery with the discrepancy noted by ${dataEn(m[2])}.`],
  // máquinas tintométricas
  [/^(\d{2}\/\d{4}): base comprada ([\d.]+) L para ([\d.]+) L tingidos \(([\d,]+)\); ressarcimento de (R\$ [\d.,]+(?: mil| mi)?)$/,
    (m) => `${m[1]}: ${numerosEn(m[2])} L of base purchased for ${numerosEn(m[3])} L tinted (${numerosEn(m[4])}); reimbursement of ${numerosEn(m[5])}`],
  [/^(\d{2}\/\d{4}): ([\d.]+) L contra ([\d.]+) L no mesmo mês do ano anterior$/,
    (m) => `${m[1]}: ${numerosEn(m[2])} L vs. ${numerosEn(m[3])} L in the same month last year`],
  // histórico das ações
  [/^Apuração publicada: ([\d.]+) L, rebate de (R\$ [\d.,]+(?: mil| mi)?)$/,
    (m) => `Settlement published: ${numerosEn(m[1])} L, rebate of ${numerosEn(m[2])}`],
  [/^Ação (AC-\d+) criada \(([A-Z_]+), (R\$ [\d.,]+(?: mil| mi)?)\)$/,
    (m) => `Action ${m[1]} created (${m[2]}, ${numerosEn(m[3])})`],
  [/^Caso aberto pela regra de auditoria \(score (\d+)\)$/, (m) => `Case opened by audit rule (score ${m[1]})`],
  [/^Caso confirmado: (.+)$/, (m) => `Case confirmed: ${frase(m[1])}`],
  [/^Caso descartado: (.+)$/, (m) => `Case dismissed: ${frase(m[1])}`],
  [/^Cliente na classe de risco (\d+)$/, (m) => `Customer in risk class ${m[1]}`],
  [/^Evidência enviada: (.+?) \(foto em (.+), a ([\d,]+) km da loja\)$/,
    (m) => `Evidence submitted: ${frase(m[1])} (photo taken in ${m[2]}, ${numerosEn(m[3])} km from the store)`],
  [/^Evidência enviada: (.+)$/, (m) => `Evidence submitted: ${frase(m[1])}`],
  [/^Evidência recusada: (.+)$/, (m) => `Evidence rejected: ${frase(m[1])}`],
  [/^Extraída para Operações em (EX-[\w-]+) \((R\$ [\d.,]+(?: mil| mi)?), ID ([\w-]+)\)$/,
    (m) => `Exported to Operations in ${m[1]} (${numerosEn(m[2])}, ID ${m[3]})`],
  [/^Marcada como suspeita: (foto longe da loja|imagem repetida), nota (\d+)\/100, (R\$ [\d.,]+(?: mil| mi)?) retidos$/,
    (m) => `Flagged as suspicious: ${m[1] === 'imagem repetida' ? 'duplicate photo' : 'photo taken far from the store'}, score ${m[2]}/100, ${numerosEn(m[3])} on hold`],
  [/^Nota de crédito (NC-\d+) emitida \((R\$ [\d.,]+(?: mil| mi)?)\)$/,
    (m) => `Credit note ${m[1]} issued (${numerosEn(m[2])})`],
  [/^Saldo a devolver de (R\$ [\d.,]+(?: mil| mi)?) \(atingimento de ([\d,]+)% da meta\)$/,
    (m) => `Balance to recover: ${numerosEn(m[1])} (${numerosEn(m[2])}% of target achieved)`],
  [/^Valor acima de (R\$ [\d.,]+(?: mil| mi)?)$/, (m) => `Amount above ${numerosEn(m[1])}`],
  [/^Valor entre (R\$ [\d.,]+(?: mil| mi)?) e (R\$ [\d.,]+(?: mil| mi)?)$/,
    (m) => `Amount between ${numerosEn(m[1])} and ${numerosEn(m[2])}`],
  [/^Vence em (\d+) dia\(s\)$/, (m) => `Due in ${m[1]} ${m[1] === '1' ? 'day' : 'days'}`],
]
