// AIM, versão de portfólio: confere a camada do recrutador (boas-vindas, tour guiado e cartão final).
// Para cada parada do tour, confere a persona, a tela aberta e o número em destaque, e captura a tela.
// Uso: com o portal no ar, `AIM_URL=http://127.0.0.1:5183 node testes/portfolio-guia.mjs` (padrão: porta 5180).
// AIM_IDIOMA=en roda em inglês (padrão: português); em inglês os números saem no formato americano.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.AIM_URL ?? 'http://127.0.0.1:5180'
const EN = process.env.AIM_IDIOMA === 'en'
const PASTA = process.env.AIM_CAPTURAS ?? `capturas/guia${EN ? '-en' : ''}`
mkdirSync(PASTA, { recursive: true })

// por parada: caminho esperado, persona e número do cartão (src/tour/paradas.ts), textos da tela que o provam
const PARADAS = EN ? [
  ['/inicio', 'Leadership', 'R$ 48.2M in trade spend, 9.3% of gross revenue', ['48.2M', '+88%', '+3%']],
  ['/verbas/roi', 'Leadership', '+88% becomes +3%', ['+88%', '+3%']],
  ['/verbas/acoes/AC-00914', 'Leadership', '+180% becomes −20%', ['+180%', '−20%']],
  ['/verbas/campanhas/q3-2026-rebate-volume', 'Leadership', 'R$ 51.00 per incremental liter', ['R$ 51.00', '98.8%']],
  ['/verbas/vendedores', 'Leadership', '−40.0% versus +80%', ['−40.0%', '+80%']],
  ['/evidencias', 'Finance', 'R$ 12K on hold', ['Tinta Viva Sorocaba']],
  ['/auditoria/anomalias/ANM-0001', 'Finance', '83.2 km from the store, R$ 32K on hold', ['83.2 km', 'R$ 32,000']],
  ['/verbas/prebates', 'Finance', 'R$ 112K to recover', ['R$ 280K', 'R$ 168K', 'R$ 112K']],
  ['/clientes/CL-0006', 'Sales rep', '3,100 of 12,101 L purchased', ['12,101 L', '3,100 L', '11,625 L', '476 L']],
  ['/parceiro/metas', 'Partner', "The same 9,001 L, on the customer's screen", ['12,101 L', '9,001 L']],
  ['/pendencias', 'Leadership', '−95%, likely loss of R$ 171K', ['−95%', 'R$ 171K']],
] : [
  ['/inicio', 'Diretoria', 'R$ 48,2 mi em verbas, 9,3% da receita bruta', ['48,2 mi', '+88%', '+3%']],
  ['/verbas/roi', 'Diretoria', '+88% vira +3%', ['+88%', '+3%']],
  ['/verbas/acoes/AC-00914', 'Diretoria', '+180% vira −20%', ['+180%', '−20%']],
  ['/verbas/campanhas/q3-2026-rebate-volume', 'Diretoria', 'R$ 51,00 por litro novo', ['R$ 51,00', '98,8%']],
  ['/verbas/vendedores', 'Diretoria', '−40,0% contra +80%', ['−40,0%', '+80%']],
  ['/evidencias', 'Finanças', 'R$ 12 mil retidos', ['Tinta Viva Sorocaba']],
  ['/auditoria/anomalias/ANM-0001', 'Finanças', '83,2 km da loja, R$ 32 mil retidos', ['83,2 km', 'R$ 32.000']],
  ['/verbas/prebates', 'Finanças', 'R$ 112 mil a devolver', ['R$ 280 mil', 'R$ 168 mil', 'R$ 112 mil']],
  ['/clientes/CL-0006', 'Vendedor', '3.100 de 12.101 L comprados', ['12.101 L', '3.100 L', '11.625 L', '476 L']],
  ['/parceiro/metas', 'Parceiro', 'Os mesmos 9.001 L, na tela do lojista', ['12.101 L', '9.001 L']],
  ['/pendencias', 'Diretoria', '−95%, perda provável de R$ 171 mil', ['−95%', 'R$ 171 mil']],
]
const T = EN
  ? { comecar: /Start the tour/, proximo: 'Next', resumo: 'See the summary', explorar: 'Explore freely', tour: 'Guided tour',
    boas: /Trade spend measured/, final: /\+88% on the slide/, voltar: 'Back to this step', casos: ['R$ 112K', 'R$ 12K', 'R$ 32K', 'R$ 156K', 'R$ 171K'] }
  : { comecar: /Começar o tour/, proximo: 'Próximo', resumo: 'Ver o resumo', explorar: 'Explorar livre', tour: 'Tour guiado',
    boas: /Verbas comerciais medidas/, final: /\+88% na apresentação/, voltar: 'Voltar para a tela deste passo', casos: ['R$ 112 mil', 'R$ 12 mil', 'R$ 32 mil', 'R$ 156 mil', 'R$ 171 mil'] }

let falhas = 0
const erros = []
function registrar(cena, ok, detalhe) {
  if (!ok) falhas++
  process.stdout.write(`${ok ? 'OK  ' : 'FALHA'} ${cena}: ${detalhe}\n`)
}

async function esperar(p) {
  await p.waitForLoadState('networkidle')
  await p.waitForFunction(() => !/Carregando|Abrindo a tela|Entrando na demo|Loading data|Loading your data|Opening the screen|Signing in to the demo/.test(document.body.innerText), null, { timeout: 30000 })
  await p.waitForTimeout(1200)
}

const navegador = await chromium.launch({ channel: 'chrome' })
try {
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: EN ? 'en-US' : 'pt-BR' })
  // primeira visita (sem boas-vindas vistas), no idioma do roteiro
  await ctx.addInitScript((idioma) => { if (!window.localStorage.getItem('aim-idioma')) window.localStorage.setItem('aim-idioma', idioma) }, EN ? 'en' : 'pt')
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(`${p.url()} :: ${e.message}`))
  p.on('console', (m) => { if (m.type() === 'error') erros.push(`${p.url()} :: ${m.text()}`) })

  await p.goto(`${BASE}/inicio?como=diretoria`)
  await esperar(p)
  registrar('Boas-vindas na primeira visita', await p.getByRole('dialog', { name: T.boas }).isVisible(), 'diálogo aberto')
  await p.screenshot({ path: `${PASTA}/00-boas-vindas.png` })
  await p.getByRole('button', { name: T.comecar }).click()

  const cartao = p.getByRole('region', { name: EN ? 'Guided tour' : 'Tour guiado' })
  for (let i = 0; i < PARADAS.length; i++) {
    const [caminho, persona, numero, naTela] = PARADAS[i]
    await p.waitForURL((u) => u.pathname === caminho, { timeout: 30000 })
    await esperar(p)
    const texto = await cartao.innerText()
    registrar(`Parada ${i + 1} · cartão`, texto.includes(numero) && texto.includes(persona), `${caminho} · ${numero}`)
    const corpo = await p.innerText('body')
    const faltam = naTela.filter((t) => !corpo.includes(t))
    registrar(`Parada ${i + 1} · tela`, faltam.length === 0, faltam.length ? `faltam: ${faltam.join(' | ')}` : naTela.join(' · '))
    registrar(`Parada ${i + 1} · persona e tela certas`, !texto.includes(T.voltar), 'sem "voltar para a tela"')
    await p.screenshot({ path: `${PASTA}/${String(i + 1).padStart(2, '0')}-parada.png` })
    await cartao.getByRole('button', { name: i + 1 === PARADAS.length ? T.resumo : T.proximo }).click()
  }
  const final = p.getByRole('dialog', { name: T.final })
  await final.waitFor()
  const tf = await final.innerText()
  registrar('Cartão final · R$ 156 mil = 112 + 12 + 32', T.casos.every((t) => tf.includes(t)), 'soma e perda evitada à parte')
  await p.screenshot({ path: `${PASTA}/12-cartao-final.png` })
  await final.getByRole('button', { name: T.explorar }).click()
  await p.reload()
  await esperar(p)
  registrar('Depois do tour: sem boas-vindas nem cartão', !(await p.getByRole('dialog').count()) && !(await cartao.count()), 'visita livre')
  registrar('Botão do tour na barra', await p.getByRole('button', { name: T.tour }).isVisible(), 'para rever')
  if (EN) {
    const faltasEn = await p.evaluate(() => window.__AIM_FALTAS_EN ?? [])
    registrar('Inglês: frases dos dados traduzidas', faltasEn.length === 0, faltasEn.slice(0, 5).join(' | ') || 'todas')
  }
  await ctx.close()
} finally {
  await navegador.close()
}
registrar('Erros de console', erros.length === 0, erros.length ? erros.slice(0, 5).join(' || ') : 'nenhum')
process.stdout.write(`\n${falhas ? `FALHA: ${falhas}` : 'Tudo certo'}\n`)
process.exit(falhas ? 1 : 0)
