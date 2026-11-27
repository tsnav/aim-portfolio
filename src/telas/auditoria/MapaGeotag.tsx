/**
 * Esquema da geotag (P1): a loja e o ponto onde a foto foi tirada, com a distância e o raio aceito.
 * Sem serviço externo de mapa: SVG com a direção real (latitude e longitude) e a escala ajustada à caixa.
 * Só é montado para os perfis de controle; os dados vêm de v_p1_geotag_sinal, que volta vazia para os demais.
 */
import { Check, X } from 'lucide-react'
import { StatusBadge, TabelaSimples, VerComoTabela, cx } from '@/componentes/base'
import { brlCheio, data } from '@/lib/formato'
import { Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, LOCALE, tr } from '@/lib/idioma'

/** Raio aceito entre a foto e a loja (app.p1_param('geotag_distancia_km')). */
export const RAIO_GEOTAG_KM = 5

export interface DadosGeotag {
  cliente: string; cidade_loja: string; cidade_foto: string | null; data_foto: string | null
  latitude: number | null; longitude: number | null; loja_latitude: number | null; loja_longitude: number | null
  distancia_km: number | null; inicio: string; fim: string; valor_retido?: number
}

/** Contexto das dicas do esquema (glossário da Auditoria; vale também na Central de Evidências). */
const CTX = 'auditoria-geotag'
const LARGURA = 360
const ALTURA = 170
const MARGEM = 46

function km(v: number | null): string {
  return v === null ? tr('n/d', 'n/a') : `${v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** Posições da loja e da foto na caixa, mantendo a direção; a distância ocupa a largura útil. */
function posicoes(g: DadosGeotag): { loja: [number, number]; foto: [number, number]; raio: number } | null {
  if (g.latitude === null || g.longitude === null || g.loja_latitude === null || g.loja_longitude === null) return null
  const cosLat = Math.cos((Number(g.loja_latitude) * Math.PI) / 180)
  const dx = (Number(g.longitude) - Number(g.loja_longitude)) * cosLat
  const dy = -(Number(g.latitude) - Number(g.loja_latitude))
  const norma = Math.hypot(dx, dy) || 1
  // segmento com a direção real; encolhe se não couber na altura da caixa
  const comprimentoMax = LARGURA - 2 * MARGEM
  const escala = Math.min(1, (ALTURA - 70) / (Math.abs(dy / norma) * comprimentoMax || 1))
  const ux = (dx / norma) * comprimentoMax * escala
  const uy = (dy / norma) * comprimentoMax * escala
  const cx0 = LARGURA / 2 - ux / 2
  const cy0 = ALTURA / 2 - uy / 2
  const comprimento = Math.hypot(ux, uy)
  const dist = Number(g.distancia_km ?? 0)
  const raio = dist > 0 ? Math.max(3, Math.min(comprimento, (RAIO_GEOTAG_KM / dist) * comprimento)) : 12
  return { loja: [cx0, cy0], foto: [cx0 + ux, cy0 + uy], raio }
}

function Confere({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={cx('inline-flex items-start gap-1.5', ok ? 'text-tinta' : 'text-critico')}>
      {ok ? <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-ok" /> : <X aria-hidden className="mt-0.5 h-4 w-4 flex-none" />}
      <span>{children}</span>
    </span>
  )
}

export function MapaGeotag({ g }: { g: DadosGeotag }) {
  const p = posicoes(g)
  const dist = g.distancia_km === null ? null : Number(g.distancia_km)
  const longe = dist !== null && dist > RAIO_GEOTAG_KM
  const naJanela = g.data_foto !== null && g.data_foto >= g.inicio && g.data_foto <= g.fim
  const rotulo = tr(`Loja em ${g.cidade_loja}; foto em ${g.cidade_foto ?? 'local desconhecido'}, a ${km(dist)} da loja.`,
    `Store in ${g.cidade_loja}; photo in ${g.cidade_foto ?? 'unknown location'}, ${km(dist)} from the store.`)
  const nd = tr('n/d', 'n/a')
  const tabela = (
    <TabelaSimples contexto={CTX} cabecalho={[tr('Ponto', 'Point'), tr('Cidade', 'City'), tr('Latitude', 'Latitude'), tr('Longitude', 'Longitude')]} linhas={[
      [tr('Loja', 'Store'), g.cidade_loja, String(g.loja_latitude ?? nd), String(g.loja_longitude ?? nd)],
      [tr('Foto', 'Photo'), g.cidade_foto ?? nd, String(g.latitude ?? nd), String(g.longitude ?? nd)],
      [tr('Distância', 'Distance'), km(dist), '', ''],
    ]} />
  )
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1.2fr)_1fr]">
      <VerComoTabela rotulo={tr('esquema', 'diagram')} tabela={tabela}>
        {p ? (
          <svg role="img" aria-label={rotulo} viewBox={`0 0 ${LARGURA} ${ALTURA}`} className="h-auto w-full rounded-md bg-superficie-2">
            <circle cx={p.loja[0]} cy={p.loja[1]} r={p.raio} fill="rgba(29,27,25,0.06)" stroke="#736D66" strokeDasharray="3 3" />
            <line x1={p.loja[0]} y1={p.loja[1]} x2={p.foto[0]} y2={p.foto[1]} stroke={longe ? '#B0213A' : '#1D1B19'} strokeWidth={2} strokeDasharray="6 4" />
            <rect x={p.loja[0] - 7} y={p.loja[1] - 7} width={14} height={14} rx={3} fill="#1D1B19" />
            <circle cx={p.foto[0]} cy={p.foto[1]} r={8} fill={longe ? '#B0213A' : '#A94A24'} stroke="#fff" strokeWidth={2} />
            <text x={p.loja[0]} y={p.loja[1] + 24} textAnchor="middle" fontSize={12} fill="#1D1B19" fontWeight={600}>{tr('Loja', 'Store')} · {g.cidade_loja}</text>
            <text x={p.foto[0]} y={p.foto[1] - 14} textAnchor="middle" fontSize={12} fill="#1D1B19" fontWeight={600}>{tr('Foto', 'Photo')} · {g.cidade_foto ?? nd}</text>
            <text x={(p.loja[0] + p.foto[0]) / 2} y={(p.loja[1] + p.foto[1]) / 2 - 8} textAnchor="middle" fontSize={14} fill={longe ? '#B0213A' : '#1D1B19'} fontWeight={700}>{km(dist)}</text>
          </svg>
        ) : (
          <p className="rounded-md bg-superficie-2 p-4 text-[14px] text-tinta-2">{tr('Foto sem geotag: sem latitude e longitude no arquivo (sinal fraco).', 'Photo without geotag: no latitude or longitude in the file (weak signal).')}</p>
        )}
        <p className="mt-2 text-[12px] text-tinta-3">{tr(`Esquema sem escala de mapa: a direção é a real; o círculo tracejado é o raio aceito de ${RAIO_GEOTAG_KM} km em volta da loja.`, `Diagram not to map scale: the direction is real; the dashed circle is the accepted ${RAIO_GEOTAG_KM} km radius around the store.`)}</p>
      </VerComoTabela>
      <dl className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-2 text-[14px]">
        <dt className="text-tinta-2"><Termo contexto={CTX}>{tr('Distância', 'Distance')}</Termo></dt>
        <dd><Confere ok={!longe}>{dist === null ? tr('Sem geotag na foto', 'No geotag on the photo') : tr(`${km(dist)} da loja (aceito até ${RAIO_GEOTAG_KM} km)`, `${km(dist)} from the store (accepted up to ${RAIO_GEOTAG_KM} km)`)}</Confere></dd>
        <dt className="text-tinta-2"><Termo contexto={CTX}>{tr('Cidade', 'City')}</Termo></dt><dd>{EN
          ? <>Photo in <b>{g.cidade_foto ?? nd}</b>; store in <b>{g.cidade_loja}</b></>
          : <>Foto em <b>{g.cidade_foto ?? 'n/d'}</b>; loja em <b>{g.cidade_loja}</b></>}</dd>
        <dt className="text-tinta-2"><Termo contexto={CTX}>{tr('Data da foto', 'Photo date')}</Termo></dt>
        <dd><Confere ok={naJanela}>{g.data_foto
          ? tr(`${data(g.data_foto)}, ${naJanela ? 'dentro' : 'fora'} da janela da ação`, `${data(g.data_foto)}, ${naJanela ? 'inside' : 'outside'} the action window`)
          : tr('Sem data na foto', 'No date on the photo')}</Confere></dd>
        <dt className="text-tinta-2"><Termo contexto={CTX}>{tr('Janela da ação', 'Action window')}</Termo></dt><dd className="num">{data(g.inicio)} {tr('a', 'to')} {data(g.fim)}</dd>
        {g.valor_retido !== undefined && Number(g.valor_retido) > 0 && (
          <><dt className="text-tinta-2"><Termo contexto={CTX}>{tr('Retido', 'On hold')}</Termo></dt><dd><StatusBadge tom="critico" dica={explicar('Retido', CTX)}>{brlCheio(g.valor_retido)} {tr('até a decisão', 'until the decision')}</StatusBadge></dd></>
        )}
      </dl>
    </div>
  )
}
