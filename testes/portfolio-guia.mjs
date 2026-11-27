// AIM, versão de portfólio: confere a camada do recrutador (boas-vindas, tour guiado e cartão final).
// Para cada parada do tour, confere a persona, a tela aberta e o número em destaque, e captura a tela.
// Uso: com o portal no ar, `AIM_URL=http://127.0.0.1:5183 node testes/portfolio-guia.mjs` (padrão: porta 5180).
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.AIM_URL ?? 'http://127.0.0.1:5180'
const PASTA = process.env.AIM_CAPTURAS ?? 'capturas/guia'
mkdirSync(PASTA, { recursive: true })

// rótulo, caminho esperado e número em destaque de cada parada (src/tour/paradas.ts)
const ESPERADO = [
  ['Diretoria', '/inicio', 'R$ 48,2 mi em verbas, 9,3% da receita bruta'],
  ['Diretoria', '/verbas/roi', '+88% vira +3%'],
  ['Diretoria', '/verbas/acoes/AC-00914', '+180% vira −20%'],
  ['Diretoria', '/verbas/campanhas/q3-2026-rebate-volume', 'R$ 51,00 por litro novo'],
  ['Diretoria', '/verbas/vendedores', '−40,0% contra +80%'],
  ['Finanças', '/evidencias', 'R$ 12 mil retidos'],
  ['Finanças', '/auditoria/anomalias/ANM-0001', '83,2 km da loja, R$ 32 mil retidos'],
  ['Finanças', '/verbas/prebates', 'R$ 112 mil a devolver'],
  ['Vendedor', '/clientes/CL-0006', '3.100 de 12.101 L comprados'],
  ['Parceiro', '/parceiro/metas', 'Os mesmos 9.001 L, na tela do lojista'],
  ['Diretoria', '/pendencias', '−95%, perda provável de R$ 171 mil'],
]
// textos da própria tela que provam que o número do cartão é o da tela
const NA_TELA = [
  ['48,2 mi', '+88%', '+3%'], ['+88%', '+3%'], ['+180%', '−20%'], ['R$ 51,00', '98,8%'], ['−40,0%', '+80%'],
  ['Tinta Viva Sorocaba'], ['83,2 km', 'R$ 32.000'], ['R$ 280 mil', 'R$ 168 mil', 'R$ 112 mil'],
  ['12.101 L', '3.100 L', '11.625 L', '476 L'], ['12.101 L', '9.001 L'], ['−95%', 'R$ 171 mil'],
]

let falhas = 0
const erros = []
function registrar(cena, ok, detalhe) {
  if (!ok) falhas++
  process.stdout.write(`${ok ? 'OK  ' : 'FALHA'} ${cena}: ${detalhe}\n`)
}

async function esperar(p) {
  await p.waitForLoadState('networkidle')
  await p.waitForFunction(() => !/Carregando|Abrindo a tela|Entrando na demo/.test(document.body.innerText), null, { timeout: 30000 })
  await p.waitForTimeout(1200)
}

const navegador = await chromium.launch({ channel: 'chrome' })
try {
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR' })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(`${p.url()} :: ${e.message}`))
  p.on('console', (m) => { if (m.type() === 'error') erros.push(`${p.url()} :: ${m.text()}`) })

  await p.goto(`${BASE}/inicio?como=diretoria`)
  await esperar(p)
  const boas = p.getByRole('dialog', { name: /Verbas comerciais medidas/ })
  registrar('Boas-vindas na primeira visita', await boas.isVisible(), 'diálogo aberto')
  await p.screenshot({ path: `${PASTA}/00-boas-vindas.png` })
  await p.getByRole('button', { name: /Começar o tour/ }).click()

  const cartao = p.getByRole('region', { name: 'Tour guiado' })
  for (let i = 0; i < ESPERADO.length; i++) {
    const [persona, caminho, numero] = ESPERADO[i]
    await p.waitForURL((u) => u.pathname === caminho, { timeout: 30000 })
    await esperar(p)
    const texto = await cartao.innerText()
    registrar(`Parada ${i + 1} · cartão`, texto.includes(numero) && texto.includes(persona), `${caminho} · ${numero}`)
    const corpo = await p.innerText('body')
    const faltam = NA_TELA[i].filter((t) => !corpo.includes(t))
    registrar(`Parada ${i + 1} · tela`, faltam.length === 0, faltam.length ? `faltam: ${faltam.join(' | ')}` : NA_TELA[i].join(' · '))
    registrar(`Parada ${i + 1} · sem "Voltar para a tela"`, !texto.includes('Voltar para a tela deste passo'), 'persona e tela certas')
    await p.screenshot({ path: `${PASTA}/${String(i + 1).padStart(2, '0')}-parada.png` })
    await cartao.getByRole('button', { name: i + 1 === ESPERADO.length ? 'Ver o resumo' : 'Próximo' }).click()
  }
  const final = p.getByRole('dialog', { name: /R\$ 156 mil/ })
  await final.waitFor()
  const tf = await final.innerText()
  registrar('Cartão final · R$ 156 mil = 112 + 12 + 32', ['R$ 112 mil', 'R$ 12 mil', 'R$ 32 mil', 'R$ 156 mil', 'R$ 171 mil'].every((t) => tf.includes(t)), 'soma e perda evitada à parte')
  await p.screenshot({ path: `${PASTA}/12-cartao-final.png` })
  await final.getByRole('button', { name: 'Explorar livre' }).click()
  await p.reload()
  await esperar(p)
  registrar('Depois do tour: sem boas-vindas nem cartão', !(await p.getByRole('dialog').count()) && !(await cartao.count()), 'visita livre')
  registrar('Botão "Tour guiado" na barra', await p.getByRole('button', { name: 'Tour guiado' }).isVisible(), 'para rever')
  await ctx.close()
} finally {
  await navegador.close()
}
registrar('Erros de console', erros.length === 0, erros.length ? erros.slice(0, 5).join(' || ') : 'nenhum')
process.stdout.write(`\n${falhas ? `FALHA: ${falhas}` : 'Tudo certo'}\n`)
process.exit(falhas ? 1 : 0)
