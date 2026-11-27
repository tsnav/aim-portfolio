// AIM, versão de portfólio: falha se algum termo proibido (privado/nomes.json) aparecer no que vai ser publicado.
// Varre todos os arquivos do projeto (menos node_modules, privado, .env*, capturas e o próprio .git) e o build (dist),
// ignorando caixa e acento; os termos de "proibidosPalavra" só contam como palavra inteira e com a caixa exata.
// Também procura nos nomes dos arquivos. Uso: `node ferramentas/varredura.mjs` (sai com código 1 se achar algo).
import { readFileSync, readdirSync, statSync } from 'node:fs'

const nomes = JSON.parse(readFileSync('privado/nomes.json', 'utf8'))
const normalizar = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const escapar = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const proibidos = nomes.proibidos.map(normalizar)
// expressões que podem aparecer de propósito (autoria) e saem do texto antes da busca; qualquer outra
// ocorrência do termo continua proibida
const permitidos = (nomes.permitidos ?? []).map(normalizar)
const semPermitidos = (x) => permitidos.reduce((t, p) => t.split(p).join(' '), x)
const porPalavra = nomes.proibidosPalavra.map((t) => [t, new RegExp(`(^|[^A-Za-z0-9_])${escapar(t)}(?![A-Za-z0-9_])`)])
const FORA = new Set(['node_modules', 'privado', '.git', 'capturas'])

function arquivos(caminho) {
  const nome = caminho.split('/').pop()
  if (FORA.has(nome) || nome.startsWith('.env')) return []
  if (statSync(caminho).isDirectory()) return readdirSync(caminho).flatMap((n) => arquivos(`${caminho}/${n}`))
  return [caminho]
}

const achados = []
for (const arquivo of readdirSync('.').flatMap((n) => arquivos(n))) {
  const nomeNorm = normalizar(arquivo)
  for (const t of proibidos) if (nomeNorm.includes(t)) achados.push(`${arquivo}: nome do arquivo contém "${t}"`)
  let texto
  try { texto = readFileSync(arquivo, 'utf8') } catch { continue }
  const norm = semPermitidos(normalizar(texto))
  for (const t of proibidos) {
    const i = norm.indexOf(t)
    if (i >= 0) achados.push(`${arquivo}: "${t}" em ...${norm.slice(Math.max(0, i - 30), i + t.length + 30).replace(/\s+/g, ' ')}...`)
  }
  for (const [t, re] of porPalavra) {
    const m = re.exec(texto)
    if (m) achados.push(`${arquivo}: "${t}" em ...${texto.slice(Math.max(0, m.index - 30), m.index + t.length + 30).replace(/\s+/g, ' ')}...`)
  }
}
for (const a of achados.slice(0, 60)) process.stdout.write(`${a}\n`)
process.stdout.write(achados.length ? `\nFALHA: ${achados.length} achados\n` : 'Varredura limpa: nenhum termo proibido.\n')
process.exit(achados.length ? 1 : 0)
