/**
 * Imagem da evidência: usa o arquivo do bucket privado quando existe; sem arquivo, mostra uma
 * ilustração gerada a partir da assinatura (mesma assinatura, mesma imagem), ou um quadro de
 * documento para itens que não são foto. Falha de leitura do arquivo vira aviso, nunca ilustração.
 */
import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, FileText, X, ZoomIn } from 'lucide-react'
import { cx } from '@/componentes/base'
import { Termo } from '@/componentes/Dica'
import { useUrlArquivo } from '@/dados/evidencias'
import { explicar } from '@/lib/glossario'
import { tr } from '@/lib/idioma'

/** Itens de checklist que são fotos (os demais são documentos). */
export function eFoto(item: string, enviadoPor: string): boolean {
  return enviadoPor !== 'S' && /foto|planograma|peça|encarte|alvará/i.test(item)
}

function semente(texto: string): () => number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i += 1) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

const CORES = ['#A94A24', '#D69A80', '#2F5D8A', '#6C8F5E', '#E2B33C', '#8A3B1B', '#5E4416', '#3F6E73', '#C7663F', '#7A6A9A']

/** Gôndola de tintas desenhada de forma determinística a partir da assinatura. */
function GondolaGerada({ assinatura, rotulo }: { assinatura: string; rotulo: string }) {
  const r = semente(assinatura)
  const parede = ['#EFE9E1', '#E7EEF0', '#F1ECE4', '#E9E6EF'][Math.floor(r() * 4)]
  const prateleiras = [0, 1, 2].map((p) => {
    const latas = Array.from({ length: 6 }, (_, i) => ({ x: 18 + i * 62 + r() * 6, alt: 34 + r() * 18, cor: CORES[Math.floor(r() * CORES.length)] }))
    return { y: 70 + p * 78, latas }
  })
  return (
    <svg viewBox="0 0 400 300" className="h-full w-full" role="img" aria-label={rotulo}>
      <rect width="400" height="300" fill={parede} />
      <rect x="0" y="262" width="400" height="38" fill="#CFC6BA" />
      {prateleiras.map((p) => (
        <g key={p.y}>
          {p.latas.map((l, i) => (
            <g key={i}>
              <rect x={l.x} y={p.y - l.alt} width="44" height={l.alt} rx="4" fill={l.cor} />
              <rect x={l.x + 6} y={p.y - l.alt + 8} width="32" height="10" rx="2" fill="#FFFFFF" opacity="0.75" />
            </g>
          ))}
          <rect x="8" y={p.y} width="384" height="7" fill="#8E857A" />
        </g>
      ))}
      <rect x="300" y="12" width="88" height="24" rx="4" fill="#1D1B19" opacity="0.8" />
      <text x="344" y="28" textAnchor="middle" fontSize="11" fill="#FFFFFF" fontFamily="Inter, sans-serif">{assinatura.slice(0, 8)}</text>
    </svg>
  )
}

const ROTULO_ILUSTRACAO = tr('Ilustração (arquivo de demonstração)', 'Illustration (demo file)')
const AVISO_LEITURA = tr('Não foi possível ler o arquivo enviado', 'Could not read the uploaded file')

function AvisoLeitura({ pequena, aoTentar }: { pequena?: boolean; aoTentar?: () => void }) {
  if (pequena) return <span className="grid h-full w-full place-items-center bg-atencao-bg"><AlertTriangle aria-hidden className="h-5 w-5 text-atencao" /></span>
  return (
    <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-2 bg-atencao-bg p-6 text-center">
      <AlertTriangle aria-hidden className="h-8 w-8 text-atencao" />
      <span className="text-[14px] font-semibold">{AVISO_LEITURA}</span>
      {aoTentar && <button type="button" onClick={aoTentar} className="text-[13px] font-semibold text-acento underline underline-offset-2">{tr('Tentar de novo', 'Try again')}</button>}
    </div>
  )
}

function QuadroDocumento({ item, pequena }: { item: string; pequena?: boolean }) {
  if (pequena) return <span className="grid h-full w-full place-items-center bg-superficie-2"><FileText aria-hidden className="h-5 w-5 text-tinta-3" /></span>
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-superficie-2 p-6 text-center">
      <FileText aria-hidden className="h-10 w-10 text-tinta-3" />
      <span className="text-[14px] font-semibold">{item}</span>
      <span className="text-[12px] text-tinta-3">{tr('Documento', 'Document')}</span>
    </div>
  )
}

interface FotoEvidenciaProps {
  id: number
  item: string
  enviadoPor: string
  caminho: string | null
  hash: string | null
  rotulo: string
  pequena?: boolean
  zoom?: boolean
  semLegenda?: boolean
}

export function FotoEvidencia({ id, item, enviadoPor, caminho, hash, rotulo, pequena, zoom, semLegenda }: FotoEvidenciaProps) {
  const url = useUrlArquivo(pequena ? null : caminho)
  const [aberta, setAberta] = useState(false)
  // falhas da <img> com a URL atual: na primeira, pede URL nova (a assinada pode ter vencido); na segunda, mostra o aviso
  const [falhas, setFalhas] = useState(0)
  const foto = eFoto(item, enviadoPor)
  const assinatura = hash ?? `ev-${id}`
  const tentarDeNovo = () => { setFalhas(0); void url.refetch() }
  const falhouLeitura = Boolean(url.error) || falhas >= 2
  const aoFalharImagem = () => {
    setFalhas((n) => n + 1)
    if (falhas === 0) void url.refetch()
  }
  const conteudo = falhouLeitura
    ? <AvisoLeitura pequena={pequena} aoTentar={tentarDeNovo} />
    : url.data
      ? <img src={url.data} alt={rotulo} onError={aoFalharImagem} className="h-full w-full object-cover" />
      : foto ? <GondolaGerada assinatura={assinatura} rotulo={rotulo} /> : <QuadroDocumento item={item} pequena={pequena} />

  const moldura = cx('relative overflow-hidden rounded-md bg-superficie-2 shadow-cartao', pequena ? 'h-10 w-14' : 'aspect-[4/3] w-full')
  if (pequena) return <span className={cx(moldura, 'inline-block align-middle')} aria-hidden>{conteudo}</span>
  return (
    <figure className="flex flex-col gap-2">
      <div className={moldura}>
        {conteudo}
        {zoom && (
          <Dialog.Root open={aberta} onOpenChange={setAberta}>
            <Dialog.Trigger className="absolute bottom-3 right-3 inline-flex h-9 items-center gap-1.5 rounded-sm bg-superficie/95 px-3 text-[13px] font-semibold shadow-cartao hover:bg-superficie">
              <ZoomIn aria-hidden className="h-4 w-4" />{tr('Ampliar', 'Enlarge')}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/60" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,1100px)] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-papel p-4 shadow-painel outline-none">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <Dialog.Title className="text-[16px] font-semibold">{rotulo}</Dialog.Title>
                  <Dialog.Description className="sr-only">{tr('Imagem ampliada da evidência', 'Enlarged evidence image')}</Dialog.Description>
                  <Dialog.Close className="inline-flex h-9 items-center gap-1 rounded-sm px-2 text-[13px] font-semibold text-tinta-2 hover:bg-superficie-2">
                    {tr('Fechar (Esc)', 'Close (Esc)')}<X aria-hidden className="h-4 w-4" />
                  </Dialog.Close>
                </div>
                <div className="aspect-[4/3] w-full overflow-hidden rounded-md">{conteudo}</div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </div>
      {!semLegenda && <figcaption className="text-[12px] text-tinta-3">
        {falhouLeitura ? AVISO_LEITURA : url.data ? tr('Arquivo enviado', 'Uploaded file') : foto ? ROTULO_ILUSTRACAO : tr('Documento enviado', 'Uploaded document')}
        {hash ? <> · <Termo dica={explicar('Assinatura', 'claims-evidencia-gemea')}>{tr('assinatura', 'signature')} <span className="num">{hash.slice(0, 8)}</span></Termo></> : null}
      </figcaption>}
    </figure>
  )
}
