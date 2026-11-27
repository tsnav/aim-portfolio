// AIM, versão de portfólio: grava os dados do site estático a partir do Supabase local.
// 1) Volta o banco ao estado inicial ("Resetar demo").
// 2) Sobe o portal no modo gravar (porta 5181) e, para cada persona, percorre as telas do tour, os links
//    encontrados (com limite por tipo de tela), as abas e as primeiras linhas clicáveis de cada tabela.
//    Cada consulta fica gravada com a chave da cadeia de chamadas (src/lib/chaveConsulta.ts).
// 3) Para cada decisão do tour (devolver ou aprovar o Co-Op, decidir evidência, marcar clawback, decidir caso),
//    grava a decisão no banco, percorre as telas do tour de todas as personas nesse estado e reseta o banco.
// 4) Baixa as fotos de evidência e grava public/dados/<persona>.json.
// Uso: com o Supabase local no ar, `node ferramentas/gravar.mjs`. Usa o Chrome instalado (channel 'chrome').
import { chromium } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const PORTA = 5181
const BASE = `http://127.0.0.1:${PORTA}`
const SAIDA = 'public/dados'
const PASTA_ARQUIVOS = 'public/evidencias'
const MAX_PAGINAS = Number(process.env.AIM_MAX_PAGINAS ?? 1500)
const MAX_POR_TIPO = 12
/** Fichas de detalhe: o robô grava todas as que aparecem como link nas telas, sem limite por tipo. */
const SEM_LIMITE = new Set(['/verbas/acoes/:codigo', '/verbas/campanhas/:codigo', '/clientes/:codigo', '/evidencias/:id', '/auditoria/anomalias/:codigo'])
const LINHAS_POR_TABELA = 2

// ---------------------------------------------------------------- hash (mesma conta de src/lib/chaveConsulta.ts)
function hashDaChave(chave) {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

// ---------------------------------------------------------------- ambiente
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split(/\r?\n/)
  .filter((l) => l && !l.startsWith('#') && l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const URL_DB = env.VITE_SUPABASE_URL
const ANON = env.VITE_SUPABASE_ANON_KEY
const SENHA = env.VITE_SENHA_DEMO
if (!URL_DB || !ANON || !SENHA) throw new Error('Faltam VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY ou VITE_SENHA_DEMO em .env.local')

/** Personas da versão de portfólio (src/lib/perfis.ts) e as telas por onde o robô começa. */
const PERSONAS = {
  diretoria: { email: 'marina.duarte@veltra.example', sementes: ['/inicio', '/pendencias', '/verbas/roi', '/verbas/campanhas',
    '/verbas/campanhas/q3-2026-rebate-volume', '/verbas/campanhas/q3-2026-rebate-volume?filtro=deadweight', '/verbas/vendedores',
    '/verbas/prebates', '/verbas/acoes', '/verbas/acoes/AC-02095', '/verbas/acoes/AC-00914', '/auditoria/riscos',
    '/auditoria/anomalias/ANM-0001', '/simulador/CN-0003', '/pendencias?painel=AC-02095'] },
  vendedor: { email: 'rafael.lima@veltra.example', sementes: ['/inicio', '/pendencias', '/clientes', '/verbas/carteira', '/verbas/acoes',
    '/verbas/acoes/AC-02095', '/verbas/acoes/AC-08648'] },
  controller: { email: 'paulo.mendes@veltra.example', sementes: ['/inicio', '/pendencias', '/evidencias', '/verbas/prebates', '/verbas/acoes',
    '/gtn/cascata', '/auditoria/riscos', '/auditoria/anomalias/ANM-0001'] },
  cliente: { email: 'jorge.almeida@veltra.example', sementes: ['/parceiro', '/parceiro/metas', '/parceiro/beneficios'] },
}

/** Telas regravadas em cada estado de decisão (sem seguir links). */
const TELAS_DO_ESTADO = {
  diretoria: ['/inicio', '/pendencias', '/pendencias?painel=AC-02095', '/verbas/acoes', '/verbas/acoes/AC-02095', '/verbas/prebates',
    '/auditoria/riscos', '/auditoria/anomalias/ANM-0001', '/simulador/CN-0003'],
  vendedor: ['/inicio', '/pendencias', '/verbas/acoes', '/verbas/acoes/AC-02095', '/verbas/carteira'],
  controller: ['/inicio', '/pendencias', '/evidencias', '/verbas/prebates', '/auditoria/riscos', '/auditoria/anomalias/ANM-0001'],
  cliente: ['/parceiro', '/parceiro/metas', '/parceiro/beneficios'],
}

// ---------------------------------------------------------------- banco
// o banco local guarda o domínio de e-mail original; a lista privada (fora do repositório) liga os dois
const NOMES = JSON.parse(readFileSync('privado/nomes.json', 'utf8'))
const paraBanco = (email) => email.replace(`@${NOMES.dominioEmailPublico}`, `@${NOMES.dominioEmailBanco}`)
const doBanco = (email) => email.replace(`@${NOMES.dominioEmailBanco}`, `@${NOMES.dominioEmailPublico}`)

async function clienteComo(email) {
  const c = createClient(URL_DB, ANON, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email: paraBanco(email), password: SENHA })
  if (error) throw new Error(`Login de ${email}: ${error.message}`)
  return c
}
const diretoria = await clienteComo(PERSONAS.diretoria.email)
const controller = await clienteComo(PERSONAS.controller.email)

async function resetar() {
  const { error } = await diretoria.rpc('fn_f4_resetar_demo')
  if (error) throw new Error(`Resetar demo: ${error.message}`)
}

/** Impressão digital do estado do banco: muda se alguma decisão ficou para trás depois do reset. */
async function impressao() {
  const partes = await Promise.all([
    diretoria.from('v_pendencias_aprovacao').select('codigo, papel').order('codigo'),
    diretoria.from('v_f4_acao').select('codigo, status').eq('codigo', 'AC-02095'),
    controller.from('evidencia').select('id, status').in('status', ['suspeita', 'enviada', 'ajuste', 'recusada', 'validada']).order('id').limit(3000),
    controller.from('v_f4_prebate').select('codigo, status, valor_devolvido').order('codigo'),
    diretoria.from('v_f6_anomalia').select('codigo, status').order('codigo'),
  ])
  for (const p of partes) if (p.error) throw new Error(`Impressão digital: ${p.error.message}`)
  return JSON.stringify(partes.map((p) => p.data))
}

// ---------------------------------------------------------------- decisões do tour
async function decisoes() {
  const ev = await controller.from('evidencia').select('id, acao:acao_id!inner(codigo)').eq('status', 'suspeita').order('id')
  if (ev.error) throw new Error(ev.error.message)
  const pb = await controller.from('v_f4_prebate').select('codigo, cliente, status').eq('status', 'clawback_aberto')
  if (pb.error) throw new Error(pb.error.message)
  const lista = [
    { id: 'fn_f4_decidir:AC-02095:devolver', cliente: diretoria, funcao: 'fn_f4_decidir',
      args: { p_codigo: 'AC-02095', p_decisao: 'devolver', p_motivo: 'Valor 3,5 vezes a margem da linha no período, fora do histórico. Refazer com um valor que se pague.' } },
    { id: 'fn_f4_decidir:AC-02095:aprovar', cliente: diretoria, funcao: 'fn_f4_decidir', args: { p_codigo: 'AC-02095', p_decisao: 'aprovar', p_motivo: null } },
    { id: 'fn_f4_decidir:AC-02095:reprovar', cliente: diretoria, funcao: 'fn_f4_decidir',
      args: { p_codigo: 'AC-02095', p_decisao: 'reprovar', p_motivo: 'Fora do histórico do cliente.' } },
  ]
  for (const e of ev.data) {
    for (const decisao of ['aceitar', 'recusar', 'ajuste']) {
      lista.push({ id: `fn_f5_decidir_evidencia:${e.id}:${decisao}`, cliente: controller, funcao: 'fn_f5_decidir_evidencia',
        args: { p_id: e.id, p_decisao: decisao, p_motivo: decisao === 'aceitar' ? null : 'Foto não comprova a execução na loja.', p_categoria: decisao === 'recusar' ? 'invalida' : null } })
    }
  }
  for (const p of pb.data) {
    for (const marcacao of ['devolvido', 'nao_devolvido']) {
      lista.push({ id: `fn_p1_marcar_clawback:${p.codigo}:${marcacao}`, cliente: controller, funcao: 'fn_p1_marcar_clawback',
        args: { p_codigo: p.codigo, p_marcacao: marcacao, p_valor: null, p_motivo: marcacao === 'nao_devolvido' ? 'Cliente não devolveu no prazo.' : null } })
    }
  }
  for (const decisao of ['confirmar_sem_recuperacao', 'descartar']) {
    lista.push({ id: `fn_f6_decidir_anomalia:ANM-0001:${decisao}`, cliente: controller, funcao: 'fn_f6_decidir_anomalia',
      args: { p_codigo: 'ANM-0001', p_decisao: decisao, p_motivo: 'Decisão registrada na demonstração.', p_forma: null, p_valor: null } })
  }
  return lista
}

// ---------------------------------------------------------------- navegador
const servidor = spawn('npx', ['vite', '--mode', 'gravar', '--port', String(PORTA), '--strictPort'], { shell: true, stdio: 'ignore' })
async function esperarServidor() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Servidor do modo gravar não subiu')
}

/** persona → { base: {chave: resposta}, estados: {id: {chave: resposta}}, arquivos: {caminho: url} } */
const gravado = {}
const usuarios = {}

async function esperar(pagina) {
  await pagina.waitForLoadState('networkidle')
  await pagina.waitForFunction(() => !/Carregando|Entrando na demo|Abrindo a tela/.test(document.body.innerText)
    && (window.__AIM_GRAVACAO?.pendentes ?? 0) === 0, null, { timeout: 45000 }).catch(() => {})
  await pagina.waitForTimeout(150)
}

async function colher(pagina, persona) {
  await esperar(pagina)
  const g = await pagina.evaluate(() => {
    const x = window.__AIM_GRAVACAO
    if (!x) return null
    const copia = { respostas: x.respostas, arquivos: x.arquivos }
    x.respostas = {}
    x.arquivos = {}
    return copia
  })
  if (!g) return
  const destino = gravado[persona]
  for (const [estado, respostas] of Object.entries(g.respostas)) {
    const alvo = estado === 'base' ? destino.base : (destino.estados[estado] ??= {})
    Object.assign(alvo, respostas)
  }
  Object.assign(destino.arquivos, g.arquivos)
}

/** Tipo da tela para limitar quantas do mesmo tipo o robô abre (ex.: /verbas/acoes/AC-1 e AC-2 são do mesmo tipo). */
function tipoDaTela(url) {
  const [caminho] = url.split('?')
  return caminho.replace(/\/[A-Z]{2,3}-[\w-]+$/, '/:codigo').replace(/\/CL-\d+$/, '/:cliente').replace(/\/\d+$/, '/:id')
}

async function interagir(pagina, persona) {
  // abas (nav > button dentro do conteúdo)
  const abas = await pagina.locator('main nav button').count()
  for (let i = 0; i < abas; i++) {
    await pagina.locator('main nav button').nth(i).click({ timeout: 3000 }).catch(() => {})
    await colher(pagina, persona)
  }
  // primeiras linhas clicáveis de cada tabela (abrem painel lateral)
  const tabelas = await pagina.locator('main table').count()
  for (let t = 0; t < tabelas; t++) {
    const linhas = pagina.locator('main table').nth(t).locator('tr[tabindex="0"]')
    const n = Math.min(await linhas.count(), LINHAS_POR_TABELA)
    for (let i = 0; i < n; i++) {
      await linhas.nth(i).click({ timeout: 3000 }).catch(() => {})
      await colher(pagina, persona)
      await pagina.keyboard.press('Escape')
      await colher(pagina, persona)
    }
  }
}

async function links(pagina) {
  const hrefs = await pagina.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')))
  return [...new Set(hrefs.filter((h) => h && h.startsWith('/') && !h.startsWith('//')))]
}

async function abrirPersona(navegador, persona, estado) {
  const contexto = await navegador.newContext({ viewport: { width: 1440, height: 900 } })
  // o estado da gravação vale para a aba; as boas-vindas ficam fechadas para o robô clicar; grava em português (o inglês é aplicado na leitura)
  await contexto.addInitScript((e) => { window.sessionStorage.setItem('aim-gravacao-estado', e); window.localStorage.setItem('aim-boas-vindas', 'vista'); window.localStorage.setItem('aim-idioma', 'pt') }, estado)
  const pagina = await contexto.newPage()
  const p = PERSONAS[persona]
  await pagina.goto(`${BASE}${p.sementes[0]}?como=${persona}`)
  await colher(pagina, persona)
  const usuario = await pagina.evaluate(() => {
    const s = JSON.parse(window.localStorage.getItem('aim-sessao') ?? 'null')
    return s?.user ? { id: s.user.id, email: s.user.email } : null
  })
  if (usuario) usuario.email = doBanco(usuario.email)
  if (!usuario || usuario.email !== p.email) throw new Error(`Login de ${persona} não ficou na sessão do navegador`)
  usuarios[persona] = usuario
  return { contexto, pagina }
}

async function percorrer(navegador, persona) {
  const { contexto, pagina } = await abrirPersona(navegador, persona, 'base')
  const fila = [...PERSONAS[persona].sementes]
  const vistos = new Set()
  const porTipo = new Map()
  let abertas = 0
  while (fila.length && abertas < MAX_PAGINAS) {
    const url = fila.shift()
    if (vistos.has(url)) continue
    vistos.add(url)
    const tipo = tipoDaTela(url)
    const semente = PERSONAS[persona].sementes.includes(url)
    if (!semente && !SEM_LIMITE.has(tipo) && (porTipo.get(tipo) ?? 0) >= MAX_POR_TIPO) continue
    porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1)
    await pagina.goto(`${BASE}${url}`)
    await colher(pagina, persona)
    abertas++
    const chegou = new URL(pagina.url())
    // só interage e segue links se a tela abriu (rota cortada cai no Início)
    if (`${chegou.pathname}` !== url.split('?')[0]) continue
    for (const h of await links(pagina)) if (!vistos.has(h)) fila.push(h)
    await interagir(pagina, persona)
  }
  process.stdout.write(`  ${persona}: ${abertas} telas, ${Object.keys(gravado[persona].base).length} consultas\n`)
  await contexto.close()
}

async function percorrerEstado(navegador, persona, estado) {
  const { contexto, pagina } = await abrirPersona(navegador, persona, estado)
  for (const url of TELAS_DO_ESTADO[persona]) {
    await pagina.goto(`${BASE}${url}`)
    await colher(pagina, persona)
    await interagir(pagina, persona)
  }
  await contexto.close()
}

async function baixarArquivos() {
  mkdirSync(PASTA_ARQUIVOS, { recursive: true })
  for (const persona of Object.keys(gravado)) {
    const arquivos = {}
    for (const [caminho, url] of Object.entries(gravado[persona].arquivos)) {
      const destino = `${PASTA_ARQUIVOS}/${caminho.replace(/[^\w./-]/g, '_')}`
      const r = await fetch(url)
      if (!r.ok) throw new Error(`Download de ${caminho}: ${r.status}`)
      mkdirSync(dirname(destino), { recursive: true })
      writeFileSync(destino, Buffer.from(await r.arrayBuffer()))
      arquivos[caminho] = destino.replace(/^public\//, '')
    }
    gravado[persona].arquivos = arquivos
  }
}

// ---------------------------------------------------------------- execução
try {
  await resetar()
  const inicial = await impressao()
  await esperarServidor()
  const navegador = await chromium.launch({ channel: 'chrome' })
  for (const persona of Object.keys(PERSONAS)) gravado[persona] = { base: {}, estados: {}, arquivos: {} }

  process.stdout.write('Estado inicial\n')
  for (const persona of Object.keys(PERSONAS)) await percorrer(navegador, persona)

  // AIM_SO_BASE=1: só o estado inicial (teste rápido do robô)
  const lista = process.env.AIM_SO_BASE ? [] : await decisoes()
  process.stdout.write(`Decisões do tour: ${lista.length}\n`)
  for (const d of lista) {
    const r = await d.cliente.rpc(d.funcao, d.args)
    if (r.error) {
      process.stdout.write(`  pulada ${d.id}: ${r.error.message}\n`)
      await resetar()
      continue
    }
    for (const persona of Object.keys(PERSONAS)) {
      await percorrerEstado(navegador, persona, d.id)
      ;(gravado[persona].estados[d.id] ??= {}).__resposta = { data: r.data, error: null }
    }
    await resetar()
    if ((await impressao()) !== inicial) throw new Error(`O reset não voltou ao estado inicial depois de ${d.id}`)
    process.stdout.write(`  ok ${d.id}\n`)
  }
  await navegador.close()
  await baixarArquivos()

  rmSync(SAIDA, { recursive: true, force: true })
  for (const persona of Object.keys(PERSONAS)) {
    const g = gravado[persona]
    const pasta = `${SAIDA}/${persona}`
    mkdirSync(pasta, { recursive: true })
    const hashes = new Map()
    const hashSemColisao = (chave) => {
      const h = hashDaChave(chave)
      if (hashes.has(h) && hashes.get(h) !== chave) throw new Error(`Colisão de hash: ${h}`)
      hashes.set(h, chave)
      return h
    }
    const indice = { persona, usuario: usuarios[persona], base: [], estados: {}, arquivos: g.arquivos }
    for (const [chave, resp] of Object.entries(g.base)) {
      const h = hashSemColisao(chave)
      writeFileSync(`${pasta}/${h}.json`, JSON.stringify(resp))
      indice.base.push(h)
    }
    for (const [id, respostas] of Object.entries(g.estados)) {
      const prefixo = hashDaChave(`estado:${id}`)
      const estado = { pasta: prefixo, consultas: [], resposta: respostas.__resposta ?? { data: 'ok', error: null } }
      for (const [chave, resp] of Object.entries(respostas)) {
        // só vai para o arquivo o que mudou em relação ao estado inicial
        if (chave === '__resposta' || JSON.stringify(g.base[chave]) === JSON.stringify(resp)) continue
        const h = hashSemColisao(chave)
        writeFileSync(`${pasta}/${prefixo}-${h}.json`, JSON.stringify(resp))
        estado.consultas.push(h)
      }
      indice.estados[id] = estado
    }
    writeFileSync(`${pasta}/indice.json`, JSON.stringify(indice))
    process.stdout.write(`${persona}: ${indice.base.length} consultas, ${Object.keys(indice.estados).length} estados, ${Object.keys(g.arquivos).length} arquivos
`)
  }
} finally {
  // no Windows o vite roda sob um shell: encerra a árvore inteira
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(servidor.pid), '/T', '/F'], { stdio: 'ignore' })
  else servidor.kill()
  await resetar().catch(() => {})
}
process.exit(0)
