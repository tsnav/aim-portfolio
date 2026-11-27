// AIM, versão de portfólio: o tour guiado com os números do roteiro de 10 minutos.
// Diretoria (passos 1 a 3 e 6), Finanças/Controller (passo 4: evidências, riscos e prebate da Litoral Norte),
// Vendedor e Parceiro no celular (passo 5). O passo 6 devolve o Co-Op da Vértice e o fim reseta a demo.
// Roda no modo ao vivo (banco local) e no site estático: os números têm de ser os mesmos.
// Uso: com o portal no ar, `AIM_URL=http://127.0.0.1:5182 node testes/portfolio-tour.mjs` (padrão: porta 5180).
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.AIM_URL ?? 'http://127.0.0.1:5180'
const PASTA = process.env.AIM_CAPTURAS ?? 'capturas/tour'
mkdirSync(PASTA, { recursive: true })

const resultados = []
const erros = []
function registrar(cena, ok, detalhe) {
  resultados.push({ cena, ok, detalhe })
  process.stdout.write(`${ok ? 'OK  ' : 'FALHA'} ${cena}: ${detalhe}\n`)
}

async function contexto(navegador, largura = 1440, altura = 900) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR' })
  // as boas-vindas da primeira visita cobririam a tela: o roteiro entra como visitante que já as viu
  // roteiro em português (os textos conferidos são os da versão PT; o inglês tem o roteiro portfolio-guia com AIM_IDIOMA=en)
  await ctx.addInitScript(() => { window.localStorage.setItem('aim-boas-vindas', 'vista'); window.localStorage.setItem('aim-idioma', 'pt') })
  const pagina = await ctx.newPage()
  pagina.on('pageerror', (e) => erros.push(`${pagina.url()} :: ${e.message}`))
  pagina.on('console', (m) => { if (m.type() === 'error') erros.push(`${pagina.url()} :: ${m.text()}`) })
  return { ctx, pagina }
}

async function esperar(pagina) {
  await pagina.waitForLoadState('networkidle')
  await pagina.waitForFunction(() => !/Carregando (os dados|seus dados|dados do banco local)/.test(document.body.innerText) && !document.body.innerText.includes('Abrindo a tela') && !document.body.innerText.includes('Entrando na demo'), null, { timeout: 30000 })
  await pagina.waitForTimeout(600)
}

async function ir(pagina, rota) {
  await pagina.goto(`${BASE}${rota}`)
  await esperar(pagina)
}

async function foto(pagina, nome, inteira = false) {
  await pagina.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: inteira })
}

async function conter(pagina, cena, textos) {
  const html = await pagina.content()
  const corpo = await pagina.innerText('body')
  const faltam = textos.filter((t) => !corpo.includes(t) && !html.includes(t))
  registrar(cena, faltam.length === 0, faltam.length ? `faltam: ${faltam.join(' | ')}` : `${textos.length} textos conferidos`)
}

async function semRolagemHorizontal(pagina, cena) {
  const [sw, cw] = await pagina.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  registrar(cena, sw <= cw, `scrollWidth ${sw}, clientWidth ${cw}`)
}

// alternativas conferidas no banco (app.prever_roi, dez/2026, modelo com o uplift de retorno decrescente, 09/11/2026): Duramar R$ 5.000 P50 +55,5%, prejuízo 33,0% (tela 33%); Velatto R$ 2.500 P50 +42,9%, prejuízo 34,9% (tela 35%)
const MOTIVO_DEVOLUCAO = 'Valor 3,5 vezes a margem da linha no período, fora do histórico. Refazer como Co-Op de até R$ 5 mil em Duramar Esmalte Premium (P50 +55%, prejuízo em 33%) ou de até R$ 2,5 mil em Velatto (P50 +43%, prejuízo em 35%), com piloto e controle por ser confiança baixa.'

const navegador = await chromium.launch({ channel: 'chrome' })
try {
  // ======================================================== ATO 1 · Diretoria (Marina Duarte), cenas 1 a 7
  const { ctx, pagina: p } = await contexto(navegador)

  // Cena 1 · Início
  await ir(p, '/inicio?como=diretoria')
  await conter(p, 'Cena 1 · Início: R$ 48,2 mi e 9,3% da receita bruta', ['Bom dia, Marina', '48,2 mi', '96%', 'Verbas consomem 9,3% da receita bruta', '+3%', '+88%',
    'Aguardando sua aprovação', 'Home Center Vértice', '−95%'])
  const altura = await p.evaluate(() => document.documentElement.scrollHeight)
  registrar('Cena 1 · Início compactado (altura da página em 1440x900)', altura <= 1400, `${altura} px (antes da F7: 1.849 px)`)
  await foto(p, '01-cena1-inicio-diretoria')

  // Cena 2 · ROI ingênuo contra líquido
  await p.getByRole('link', { name: /ROI líquido das ações/ }).click()
  await p.waitForURL('**/verbas/roi')
  await esperar(p)
  await conter(p, 'Cena 2 · ROI histórico +88% contra +3%', ['ROI histórico', '+88%', '+3%', 'Ações que destruíram valor', 'AC-00914', 'Rede Cor Plena'])
  await foto(p, '02-cena2-roi-historico')
  await p.getByRole('link', { name: 'Abrir AC-00914' }).click()
  await p.waitForURL('**/verbas/acoes/AC-00914')
  await esperar(p)
  await p.getByRole('button', { name: 'Como calculamos' }).first().click()
  await conter(p, 'Cena 2 · Rede Cor Plena: +180% vira −20%', ['Verba de promoção', 'Rede Cor Plena', '+180%', '−20%', '112.000', '56.000', '24.000', '32.000'])
  await foto(p, '03-cena2-acao-cor-plena')

  // Cena 3 · deadweight
  await ir(p, '/inicio')
  await p.getByRole('button', { name: /Acordos Comerciais/ }).click()
  await esperar(p)
  await p.getByRole('link', { name: /Deadweight acima de 90%/ }).click()
  await esperar(p)
  await p.getByRole('row', { name: /Atacado Pampa Tintas/ }).click()
  await p.waitForTimeout(500)
  await conter(p, 'Cena 3 · Atacado Pampa Tintas: R$ 51,00 por litro novo', ['Atacado Pampa Tintas', 'R$ 91,8 mil', '+1,2%', 'R$ 51,00', '98,8%'])
  await foto(p, '04-cena3-deadweight-pampa')

  // Cena 4 · prebate
  await ir(p, '/inicio')
  await p.getByRole('link', { name: 'Ver prebate' }).click()
  await esperar(p)
  await conter(p, 'Cena 4 · Atlântica em risco', ['Distribuidora Atlântica', '61%', '84%', 'R$ 67,2 mil'])
  await foto(p, '05-cena4-prebate-atlantica')
  // Cena 7 · vendedores
  await ir(p, '/verbas/vendedores')
  // Otávio: (341.960 − 569.934) ÷ 569.934 = −40,0%; Rafael: (358.646 − 199.248) ÷ 199.248 = +80,0% (uplift de 09/11/2026)
  await conter(p, 'Cena 7 · Otávio −40,0% e Rafael +80%', ['Otávio Prado usa 1,35x a verba média', '−40,0%', 'R$ 569,9 mil', 'R$ 342 mil', 'Rafael Lima', 'R$ 199,2 mil', 'R$ 358,6 mil', '+80%'])
  await foto(p, '10-cena7-vendedores')

  // ======================================================== Finanças (Paulo Mendes, Controller), passo 4
  const fin = await contexto(navegador)
  const f = fin.pagina
  await ir(f, '/inicio?como=controller')
  await conter(f, 'Passo 4 · Início de Finanças', ['Bom dia, Paulo', '48,2 mi', 'Onde você decide', 'Central de Evidências'])
  await foto(f, '05b-passo4-inicio-financas')
  await ir(f, '/verbas/prebates?aba=encerrados&painel=AC-02054')
  await conter(f, 'Cena 4 · Litoral Norte: R$ 112 mil aguardando a marcação do Controller', ['Distribuidora Litoral Norte', 'R$ 280 mil', 'R$ 168 mil', 'R$ 112 mil', 'Aguardando marcação do Controller'])
  registrar('Cena 4 · sem "sem cobrança há X dias"', !/sem cobrança|há \d+ dias/.test(await f.innerText('body')), 'a devolução é marcada pelo Controller, fora do portal')
  await foto(f, '06-cena4-litoral-norte')

  // Passo 4 · sinal de geotag na Auditoria: foto do Display tirada longe da loja, decidida pelo Controller
  await ir(f, '/auditoria/riscos')
  await conter(f, 'Cena 5 · Riscos com a foto longe da loja', ['Riscos e anomalias', 'ANM-0001', 'Foto longe da loja', 'Loja Mão de Tinta Ribeirão Preto', 'R$ 32.000', 'R$ 44 mil retidos em 2 casos até a decisão'])
  await foto(f, '07-cena5-riscos-geotag')
  await ir(f, '/auditoria/anomalias/ANM-0001')
  await conter(f, 'Cena 5 · caso ANM-0001: foto em Franca a 83,2 km', ['ANM-0001', 'Loja Mão de Tinta Ribeirão Preto', 'AC-08648', 'R$ 32.000', 'Foto em Franca; loja em Ribeirão Preto', '83,2 km', 'O cliente e o vendedor não veem este sinal'])
  await foto(f, '08-cena5-caso-geotag')

  // Passo 4 · evidência repetida, fotos lado a lado
  await ir(f, '/evidencias')
  await conter(f, 'Cena 6 · Central de Evidências com a suspeita', ['Central de Evidências', '2 evidências suspeitas', 'Tinta Viva Sorocaba', 'Tinta Viva Campinas'])
  await f.getByRole('link', { name: 'Analisar' }).first().click()
  await f.waitForURL(/\/evidencias\/\d+$/)
  await esperar(p)
  await conter(f, 'Cena 6 · Sorocaba nota 31, R$ 12 mil retidos', ['Tinta Viva Sorocaba', 'Suspeita de duplicidade', '31/100', '92/100', '78,1 km', 'R$ 12 mil retidos (100% do valor da ação)', 'Tinta Viva Campinas'])
  await foto(f, '09-cena6-fotos-lado-a-lado')

  await fin.ctx.close()

  // ======================================================== ATO 2 · Vendedor (Rafael Lima), cena 8
  const v = await contexto(navegador)
  await ir(v.pagina, '/inicio?como=vendedor')
  await conter(v.pagina, 'Cena 8 · Início do Rafael', ['Bom dia, Rafael', 'Seus 16 clientes', 'Casa das Cores', '12.101 L', 'Tintas Horizonte'])
  await foto(v.pagina, '11-cena8-inicio-vendedor')
  await v.pagina.getByRole('link', { name: /Clientes a menos de 15% de subir/ }).click()
  await esperar(v.pagina)
  await v.pagina.getByRole('row', { name: /Casa das Cores/ }).first().click()
  await esperar(v.pagina)
  await conter(v.pagina, 'Cena 8 · ficha da Casa das Cores', ['Casa das Cores', '8.700 L', '12.101 L', '3.100 L', '11.625 L', '476 L'])
  await foto(v.pagina, '12-cena8-ficha-casa-das-cores')
  await ir(v.pagina, '/verbas/acoes/AC-02095')
  await conter(v.pagina, 'Cena 8 · Co-Op da Vértice aguardando a Diretoria', ['Co-Op de marketing', 'Home Center Vértice', 'Diretoria', 'Nota da mídia', '−95%', 'Perda provável: R$ 171 mil'])
  await foto(v.pagina, '13-cena8-coop-vertice-vendedor')
  // a ação da cena 5 é do Rafael: para ele, nada do sinal de geotag (nem texto, nem retenção, nem "em auditoria")
  await ir(v.pagina, '/verbas/acoes/AC-08648')
  const corpoAcaoRafael = await v.pagina.innerText('body')
  const vazou = ['Franca', '83,2', 'geotag', 'longe da loja', 'retidos', 'Em auditoria', 'Local confere'].filter((t) => corpoAcaoRafael.includes(t))
  registrar('Cena 5 · vendedor da ação não vê o sinal de geotag', vazou.length === 0, vazou.length ? `apareceu: ${vazou.join(' | ')}` : 'AC-08648 aparece como evidência em análise')
  await v.ctx.close()

  // ======================================================== ATO 3 · Parceiro (Seu Jorge, Casa das Cores), cena 9, no celular
  const c = await contexto(navegador, 390, 844)
  await ir(c.pagina, '/parceiro?como=cliente')
  await conter(c.pagina, 'Cena 9 · portal no celular', ['Olá, Casa das Cores', '12.101 L', 'Gold', '91%', 'R$ 1.125', 'Dados fictícios'])
  await semRolagemHorizontal(c.pagina, 'Cena 9 · sem rolagem horizontal em 390 px')
  await foto(c.pagina, '14-cena9-parceiro-inicio-celular')
  await c.pagina.getByRole('link', { name: 'Metas', exact: true }).click()
  await esperar(c.pagina)
  await conter(c.pagina, 'Cena 9 · Minhas metas', ['Minhas metas', '12.101 L', '9.001 L', '6,5%', 'Seu nível'])
  await foto(c.pagina, '15-cena9-minhas-metas-celular')
  await c.pagina.getByRole('link', { name: 'Benefícios', exact: true }).click()
  await esperar(c.pagina)
  await conter(c.pagina, 'Cena 9 · Meus benefícios', ['Meus benefícios', 'Máquina tintométrica, out/26', 'R$ 1.125', 'R$ 7.473 disponíveis de R$ 13.473'])
  await foto(c.pagina, '16-cena9-meus-beneficios-celular')
  const corpoCliente = await c.pagina.innerText('body')
  registrar('Cena 9 · parceiro não vê margem nem outros clientes', !/margem|Home Center Vértice|Rafael Lima|rebate/i.test(corpoCliente), 'sem margem, sem outros clientes, sem "rebate"')
  registrar('Cena 9 · parceiro não vê nada da checagem de local', !/geotag|geoloc|localiza|km da loja|longe da loja/i.test(corpoCliente), 'sem geotag, localização ou distância')
  await c.ctx.close()

  // ======================================================== ATO 4 · Diretoria decide, cenas 10 e 11
  // Cena 10 · Co-Op da Vértice pela previsão do modelo: devolver, não aprovar (decisão S5)
  await ir(p, '/inicio?como=diretoria')
  await p.getByRole('button', { name: /Revisar e aprovar Co-Op de marketing/ }).click()
  await esperar(p)
  // P50 −95,11%: 180.000 × 0,9511 = R$ 171,2 mil; P90 −89,06%: 180.000 × 0,8906 = R$ 160,3 mil; P10 −100,48%: 180.000 × 1,0048 = R$ 180,9 mil; ingênuo −93,77%
  await conter(p, 'Cena 10 · previsão do modelo no painel', ['Co-Op de marketing', 'R$ 180 mil', '−94%', '−95%', '−100% a −89%', 'Toda a faixa abaixo de zero', 'Confiança baixa',
    'Perda provável: R$ 171 mil', 'R$ 160 mil a R$ 181 mil'])
  await foto(p, '17-cena10-painel-coop-vertice')
  await p.getByRole('button', { name: 'Devolver', exact: true }).click()
  await p.getByLabel(/Motivo/).fill(MOTIVO_DEVOLUCAO)
  await foto(p, '18-cena10-motivo-devolucao')
  await p.getByRole('button', { name: 'Confirmar devolução' }).click()
  await p.waitForTimeout(1500)
  await conter(p, 'Cena 10 · devolução registrada', ['devolvida para ajuste'])
  await foto(p, '19-cena10-devolvida')

  // Cena 11 · síntese no Início
  await ir(p, '/inicio')
  await conter(p, 'Cena 11 · Início sem o Co-Op na fila da Diretoria', ['48,2 mi', 'Distribuidora Rio Claro', 'Rede Tons do Sul'])
  await foto(p, '20-cena11-inicio')
  // R$ 156 mil = 112 (Litoral Norte, a devolver) + 12 (Tinta Viva, retido) + 32 (ANM-0001, retido); os R$ 44 mil retidos vêm da Auditoria
  await ir(p, '/auditoria/riscos')
  await conter(p, 'Cena 11 · R$ 156 mil = 112 + 12 + 32', ['R$ 44 mil retidos em 2 casos até a decisão', 'Distribuidora Litoral Norte', 'R$ 112.000', 'R$ 32.000', 'Tinta Viva Sorocaba'])

  // ======================================================== Extensões da Onda 3 (fora dos 10 minutos, para perguntas)
  await ir(p, '/simulador/CN-0003')
  await conter(p, 'Extra · Simulador: o mesmo Co-Op em cenário', ['perde dinheiro em 100% das simulações', 'mesmo com R$ 30 mil a chance segue em 100%', 'prejuízo de R$ 171,2 mil'])
  await foto(p, '21-extra-simulador-coop-vertice')
  await ir(p, '/auditoria/riscos')
  await conter(p, 'Extra · Auditoria: 9 casos, R$ 238,5 mil; Bandeirante', ['Riscos e anomalias', '9 itens por score · R$ 238.467 em risco', 'Distribuidora Litoral Norte', 'Tintas Bandeirante', 'R$ 48.384'])
  await foto(p, '23-extra-auditoria-riscos')
  // telas cortadas na versão de portfólio caem no Início
  for (const rota of ['/jbp/JBP-2026-08', '/calendario', '/programa', '/politica/segmentos', '/maquinas']) {
    await ir(p, rota)
    registrar(`Corte · ${rota} volta ao Início`, new URL(p.url()).pathname === '/inicio', new URL(p.url()).pathname)
  }

  // Resetar demo (dois passos) e conferir que o Co-Op voltou para a Diretoria
  await ir(p, '/inicio')
  await p.getByRole('button', { name: /Demo/ }).click()
  await p.getByRole('button', { name: 'Resetar demo' }).click()
  await p.getByRole('button', { name: 'Resetar demo' }).click()
  await p.waitForURL('**/inicio')
  await p.waitForTimeout(2500)
  await esperar(p)
  await conter(p, 'Reset · Co-Op da Vértice de volta à fila da Diretoria', ['Aguardando sua aprovação', 'Home Center Vértice', '−95%'])
  await ctx.close()
} finally {
  await navegador.close()
}

registrar('Console sem erros', erros.length === 0, erros.length ? erros.slice(0, 5).join(' || ') : 'zero erros')
const ok = resultados.filter((r) => r.ok).length
writeFileSync(`${PASTA}/resultado.json`, JSON.stringify({ quando: new Date().toISOString(), ok, total: resultados.length, resultados, erros }, null, 2))
process.stdout.write(`\n${ok} de ${resultados.length} verificações OK; ${erros.length} erros de console.\n`)
process.exit(ok === resultados.length ? 0 : 1)
