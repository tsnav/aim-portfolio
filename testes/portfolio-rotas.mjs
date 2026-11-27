// AIM, versão de portfólio (fase A): confere rotas e links por perfil.
// 1) Cada tela mantida abre para o perfil dono, sem cair no Início e sem erro na tela.
// 2) Todo link interno que aparece nessas telas leva a uma tela que o perfil abre (nenhum link para tela cortada).
// 3) As rotas cortadas caem no Início (ou no Início do parceiro).
// 4) No site estático (AIM_URL apontando para o modo estatico), nenhuma tela pede consulta sem dado gravado.
// 5) Com AIM_IDIOMA=en: nenhuma linha de texto em português escapou nas telas e nenhuma frase dos dados ficou sem
//    tradução (window.__AIM_FALTAS_EN). Padrão: português.
// Uso: com o portal no ar, `node testes/portfolio-rotas.mjs` (padrão: porta 5180, modo ao vivo) ou
// `AIM_URL=http://127.0.0.1:5182 node testes/portfolio-rotas.mjs` (modo estatico). Usa o Chrome instalado (channel 'chrome').
import { chromium } from '@playwright/test'

const BASE = process.env.AIM_URL ?? 'http://127.0.0.1:5180'
const IDIOMA = process.env.AIM_IDIOMA === 'en' ? 'en' : 'pt'
const EN = IDIOMA === 'en'

/** Palavras que só existem em português (os nomes próprios da demo não usam nenhuma delas). */
const PALAVRAS_PT = /(^|[^\p{L}])(não|ação|ações|verba|verbas|aprovação|aprovar|aprovada|clientes|vendedor|campanha|prazo|meta|mês|semanas|faltam|já|até|você|também|está|então|quando|ainda|sobre|depois|antes|valor|período|ganho|devolver|evidência|evidências|pendências|início|tela|dados|cenário|previsto|líquido|ingênuo)(?![\p{L}])/iu
const vazamentos = new Map()

/** Telas mantidas por perfil. */
const TELAS = {
  diretoria: ['/inicio', '/pendencias', '/verbas/roi', '/verbas/campanhas', '/verbas/campanhas/q3-2026-rebate-volume', '/verbas/vendedores',
    '/verbas/prebates', '/verbas/acoes', '/verbas/acoes/AC-02095', '/verbas/acoes/AC-00914', '/auditoria/riscos', '/auditoria/anomalias/ANM-0001', '/simulador/CN-0003'],
  vendedor: ['/inicio', '/pendencias', '/clientes', '/verbas/carteira', '/verbas/acoes', '/verbas/acoes/AC-02095'],
  controller: ['/inicio', '/pendencias', '/evidencias', '/verbas/prebates', '/verbas/acoes', '/gtn/cascata', '/auditoria/riscos', '/auditoria/anomalias/ANM-0001'],
  cliente: ['/parceiro', '/parceiro/metas', '/parceiro/beneficios'],
}

/** Rotas que saíram da versão de portfólio. */
const CORTADAS = ['/politica/segmentos', '/maquinas', '/jbp', '/calendario', '/programa', '/copiloto', '/arquitetura', '/verbas/claims',
  '/verbas/saida-nc', '/verbas/validade', '/verbas/visao-geral', '/verbas/acoes/nova', '/verbas/campanhas/nova', '/verbas/campanhas/historico',
  '/gtn/provisoes', '/gtn/passivo', '/gtn/reversoes', '/auditoria/trilha', '/simulador/comparar', '/clientes/CL-0001/politica']
const CORTADAS_PARCEIRO = ['/parceiro/maquina', '/parceiro/segmento', '/parceiro/plano', '/parceiro/evidencias', '/parceiro/solicitacoes']

const resultados = []
function registrar(caso, ok, detalhe = '') {
  resultados.push({ caso, ok })
  process.stdout.write(`${ok ? 'OK   ' : 'FALHA'} ${caso}${detalhe ? `: ${detalhe}` : ''}\n`)
}

async function esperar(pagina) {
  await pagina.waitForLoadState('networkidle')
  await pagina.waitForFunction(() => !/Carregando|Entrando na demo|Abrindo a tela|Loading data|Loading your data|Opening the screen|Signing in to the demo/.test(document.body.innerText), null, { timeout: 30000 })
}

const faltas = new Set()
const faltasEn = new Set()

/** Linhas visíveis com palavra só do português (versão em inglês). */
async function procurarPortugues(pagina, onde) {
  const linhas = (await pagina.innerText('body')).split('\n').map((l) => l.trim()).filter((l) => PALAVRAS_PT.test(l))
  for (const l of linhas) if (!vazamentos.has(l)) vazamentos.set(l, onde)
}

async function abrir(pagina, rota) {
  await pagina.goto(`${BASE}${rota}`)
  await esperar(pagina)
  for (const f of await pagina.evaluate(() => window.__AIM_FALTAS ?? [])) faltas.add(`${rota} :: ${f}`)
  if (EN) for (const f of await pagina.evaluate(() => window.__AIM_FALTAS_EN ?? [])) faltasEn.add(f)
  return new URL(pagina.url()).pathname
}

/** Links internos da tela (sem âncora e sem ?query). */
async function links(pagina) {
  const hrefs = await pagina.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')))
  return [...new Set(hrefs.filter((h) => h && h.startsWith('/')).map((h) => h.split(/[?#]/)[0]))]
}

const navegador = await chromium.launch({ channel: 'chrome' })
for (const [chave, telas] of Object.entries(TELAS)) {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } })
  // as boas-vindas da primeira visita cobririam a tela: o roteiro entra como visitante que já as viu
  await contexto.addInitScript((idioma) => { window.localStorage.setItem('aim-boas-vindas', 'vista'); window.localStorage.setItem('aim-idioma', idioma) }, IDIOMA)
  const pagina = await contexto.newPage()
  const errosConsole = []
  pagina.on('console', (m) => { if (m.type() === 'error') errosConsole.push(m.text()) })
  pagina.on('pageerror', (e) => errosConsole.push(e.message))
  await pagina.goto(`${BASE}${telas[0]}?como=${chave}`)
  await esperar(pagina)

  const encontrados = new Set()
  for (const rota of telas) {
    const final = await abrir(pagina, rota)
    const texto = await pagina.innerText('main')
    const falhou = /Não foi possível|fora do seu escopo ou inexistente|Algo deu errado|Could not|out of your scope|Something went wrong/.test(texto)
    if (EN) await procurarPortugues(pagina, `${chave} ${rota}`)
    registrar(`${chave} abre ${rota}`, final === rota && !falhou, final !== rota ? `caiu em ${final}` : falhou ? 'tela com erro' : '')
    for (const h of await links(pagina)) encontrados.add(h)
  }
  // todo link encontrado abre de verdade (não cai no Início)
  for (const h of [...encontrados].sort()) {
    if (h === '/inicio' || h === '/parceiro') continue
    const final = await abrir(pagina, h)
    const esperado = h === '/simulador' ? '/simulador/CN-0003' : h
    registrar(`${chave} link ${h}`, final === esperado, final !== esperado ? `caiu em ${final}` : '')
  }
  // rotas cortadas caem no Início
  const inicio = chave === 'cliente' ? '/parceiro' : '/inicio'
  for (const rota of chave === 'cliente' ? CORTADAS_PARCEIRO : CORTADAS) {
    const final = await abrir(pagina, rota)
    registrar(`${chave} cortada ${rota}`, final === inicio, `foi para ${final}`)
  }
  registrar(`${chave} sem erro no console`, errosConsole.length === 0, errosConsole.slice(0, 3).join(' | '))
  await contexto.close()
}
await navegador.close()

registrar('nenhuma consulta sem dado gravado', faltas.size === 0, [...faltas].slice(0, 5).join(' | '))
if (EN) {
  registrar('inglês: nenhuma frase dos dados sem tradução', faltasEn.size === 0, `${faltasEn.size} frases`)
  for (const f of [...faltasEn].slice(0, 40)) process.stdout.write(`      dado: ${f}\n`)
  registrar('inglês: nenhum texto em português nas telas', vazamentos.size === 0, `${vazamentos.size} linhas`)
  for (const [l, onde] of [...vazamentos].slice(0, 60)) process.stdout.write(`      ${onde}: ${l.slice(0, 140)}\n`)
}
const falhas = resultados.filter((r) => !r.ok)
process.stdout.write(`\n${resultados.length - falhas.length} de ${resultados.length} verificações OK\n`)
process.exit(falhas.length ? 1 : 0)
