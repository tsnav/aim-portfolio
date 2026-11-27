// AIM, versão de portfólio: aplica as trocas de nome (privado/nomes.json, fora do repositório) nos arquivos de texto
// do projeto e mostra quantas trocas fez em cada arquivo. Rodar uma vez; rodar de novo não muda nada.
// Uso: `node ferramentas/renomear.mjs`.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const nomes = JSON.parse(readFileSync('privado/nomes.json', 'utf8'))
const escapar = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const trocas = nomes.substituicoes.map(([de, para, o]) => [o?.palavra ? new RegExp(`\\b${escapar(de)}\\b`, 'g') : new RegExp(escapar(de), 'g'), para])

const ALVOS = ['src', 'testes', 'ferramentas', 'calculo', 'index.html', 'package.json', 'package-lock.json']
const IGNORAR = new Set(['ferramentas/renomear.mjs', 'ferramentas/varredura.mjs'])
const TEXTO = /\.(tsx?|mjs|js|json|html|css|md|py|ini|txt)$/

function arquivos(caminho) {
  if (caminho.split('/').pop() === '__pycache__') return []
  if (statSync(caminho).isDirectory()) return readdirSync(caminho).flatMap((n) => arquivos(join(caminho, n).replace(/\\/g, '/')))
  return TEXTO.test(caminho) ? [caminho] : []
}

let total = 0
for (const arquivo of ALVOS.flatMap(arquivos)) {
  if (IGNORAR.has(arquivo)) continue
  const antes = readFileSync(arquivo, 'utf8')
  let depois = antes
  let n = 0
  for (const [de, para] of trocas) depois = depois.replace(de, () => { n++; return para })
  if (n > 0) {
    writeFileSync(arquivo, depois)
    total += n
    process.stdout.write(`${String(n).padStart(4)}  ${arquivo}\n`)
  }
}
process.stdout.write(`${total} trocas\n`)
