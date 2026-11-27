// AIM, versão de portfólio: alinha o rótulo em inglês do glossário (src/lib/glossario/en/*.ts) com a tradução
// que as telas usam. Na versão em inglês, a dica é achada pelo texto exibido; se a tela traduz "Passivo" como
// "Open liability" e o glossário diz "Outstanding liability", a dica some. Este script lê os pares
// tr('português', 'inglês') literais do código e, para cada verbete cujo rótulo em português aparece num par,
// troca o rótulo em inglês pelo da tela (o verbete continua achável também pela chave em português).
// Uso: `node ferramentas/alinhar-glossario.mjs` (mostra o que mudou; rodar de novo não muda nada).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Lê um literal de string JS (aspas simples ou duplas) a partir da posição i; devolve [texto, fim] ou null. */
function literal(src, i) {
  const q = src[i]
  if (q !== "'" && q !== '"') return null
  let s = ''
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j]
    if (c === '\\') { s += src[j + 1]; j++; continue }
    if (c === q) return [s, j + 1]
    if (c === '\n') return null
    s += c
  }
  return null
}

const pular = (src, i) => { while (/\s/.test(src[i] ?? '')) i++; return i }

/** Pares tr('pt', 'en') com os dois lados literais. */
function pares(src) {
  const saida = []
  let i = 0
  while ((i = src.indexOf('tr(', i)) >= 0) {
    if (/[\w$.]/.test(src[i - 1] ?? '')) { i += 3; continue }
    const a = literal(src, pular(src, i + 3))
    if (a) {
      let j = pular(src, a[1])
      if (src[j] === ',') {
        const b = literal(src, pular(src, j + 1))
        if (b && src[pular(src, b[1])] === ')') saida.push([a[0], b[0]])
      }
    }
    i += 3
  }
  return saida
}

const norm = (x) => x.replace(/\s+/g, ' ').trim().replace(/:$/, '').toLowerCase()
const arquivos = (c) => statSync(c).isDirectory() ? readdirSync(c).flatMap((n) => arquivos(join(c, n))) : /\.tsx?$/.test(c) ? [c] : []

const traducoes = new Map()
const conflitos = new Map()
for (const f of arquivos('src')) {
  if (f.replace(/\\/g, '/').includes('/glossario/')) continue
  for (const [pt, en] of pares(readFileSync(f, 'utf8'))) {
    const k = norm(pt)
    if (traducoes.has(k) && traducoes.get(k) !== en) (conflitos.get(k) ?? conflitos.set(k, new Set([traducoes.get(k)])).get(k)).add(en)
    else traducoes.set(k, en)
  }
}

let trocas = 0
for (const f of arquivos('src/lib/glossario/en')) {
  const linhas = readFileSync(f, 'utf8').split('\n')
  let mudou = false
  for (let n = 0; n < linhas.length; n++) {
    const l = linhas[n]
    const ini = pular(l, 0)
    const chave = literal(l, ini)
    if (!chave) continue
    let j = pular(l, chave[1])
    if (l[j] !== ':') continue
    j = pular(l, j + 1)
    if (l[j] !== '[') continue
    const posRotulo = pular(l, j + 1)
    const rotulo = literal(l, posRotulo)
    if (!rotulo) continue
    const pt = chave[0].includes('|') ? chave[0].split('|')[1] : chave[0]
    const daTela = traducoes.get(norm(pt))
    if (!daTela || conflitos.has(norm(pt)) || norm(daTela) === norm(rotulo[0])) continue
    const comoLiteral = `'${daTela.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
    linhas[n] = `${l.slice(0, posRotulo)}${comoLiteral}${l.slice(rotulo[1])}`
    process.stdout.write(`${f}: "${rotulo[0]}" → "${daTela}"\n`)
    trocas++
    mudou = true
  }
  if (mudou) writeFileSync(f, linhas.join('\n'))
}
process.stdout.write(`${trocas} rótulos alinhados; ${traducoes.size} pares lidos; ${conflitos.size} rótulos com traduções diferentes na tela (não alterados)\n`)
for (const [k, v] of [...conflitos].slice(0, 20)) process.stdout.write(`  conflito "${k}": ${[...v].join(' | ')}\n`)
