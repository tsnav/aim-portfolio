/** Peças comuns da sessão Auditoria e anomalias (F6): selos de score e situação, chips de sinais e datas com hora. */
import type { ReactNode } from 'react'
import { OctagonAlert, ShieldAlert } from 'lucide-react'
import { StatusBadge, cx } from '@/componentes/base'
import { FAIXA, faixaDoScore, situacao, type AnomaliaLinha, type Sinal } from '@/dados/auditoria'
import { NOME_PAPEL } from '@/lib/perfis'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { LOCALE, tr } from '@/lib/idioma'

const FUSO = 'America/Sao_Paulo'
const fmtDataHora = new Intl.DateTimeFormat(LOCALE, { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtData = new Intl.DateTimeFormat(LOCALE, { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' })

/** Instante (timestamptz) em data e hora de Brasília: 21/10/2026 10:00. */
export function dataHora(ts: string | null | undefined): string {
  return ts ? fmtDataHora.format(new Date(ts)).replace(',', '') : tr('n/d', 'n/a')
}

/** Instante (timestamptz) só com a data de Brasília. */
export function dataDoInstante(ts: string | null | undefined): string {
  return ts ? fmtData.format(new Date(ts)) : tr('n/d', 'n/a')
}

/** Nome do perfil para a tela (rótulos do portal; "sistema" é a regra automática). */
export function nomePerfil(papel: string | null | undefined): string {
  if (!papel) return ''
  if (papel === 'sistema') return tr('Sistema', 'System')
  return NOME_PAPEL[papel] ?? papel
}

/** Score com a faixa: sempre número, ícone e palavra. */
export function SeloScore({ score }: { score: number }) {
  const f = FAIXA[faixaDoScore(score)]
  return (
    <StatusBadge tom={f.tom} icone={f.tom === 'critico' ? OctagonAlert : undefined} dica={explicar(`Score ${f.chave}`, 'auditoria')}>
      <span className="num">{score}</span> · {f.rotulo}
    </StatusBadge>
  )
}

export function SeloSituacao({ a }: { a: AnomaliaLinha }) {
  const s = situacao(a)
  return <StatusBadge tom={s.tom} contexto="auditoria">{s.rotulo}</StatusBadge>
}

/** Sinais do score em chips: o que pesou e quantos pontos. */
export function ChipsSinais({ sinais }: { sinais: Sinal[] }) {
  return (
    <ul aria-label={tr('Sinais do score', 'Score signals')} className="flex flex-wrap gap-1.5">
      {sinais.map((s) => (
        <Dica key={s.sinal} texto={explicar(`Sinal ${s.sinal}`, 'auditoria')}><li className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px]',
          s.pontos >= 60 ? 'bg-critico-bg text-tinta' : 'bg-superficie-2 text-tinta')}>
          {s.pontos >= 60 && <ShieldAlert aria-hidden className="h-3.5 w-3.5 text-critico" />}
          {s.texto}
          <b className="num">+{s.pontos}</b>
        </li></Dica>
      ))}
    </ul>
  )
}

/** Linha "rótulo: valor" de quadro de evidência; o rótulo busca a dica no contexto dado. */
export function Par({ rotulo, children, contexto = 'auditoria-ev' }: { rotulo: string; children: ReactNode; contexto?: string }) {
  return <div className="contents"><dt className="text-tinta-2"><Termo contexto={contexto}>{rotulo}</Termo></dt><dd>{children}</dd></div>
}
