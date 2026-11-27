/**
 * ROI previsto com faixa: valor provável, faixa de 80%, chance de
 * prejuízo e confiança. Usado no formulário de criação, na aprovação e no acompanhamento da ação.
 */
import type { ReactNode } from 'react'
import { ComoCalculamos, ParRoi, StatusBadge, type Tom } from '@/componentes/base'
import { brlCentavos, inteiroBR, litros, pct } from '@/lib/formato'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'

export interface Previsao {
  p10: number; p50: number; p90: number; ingenuo_p50: number; prob_negativo: number | null
  confianca: 'alta' | 'media' | 'baixa'; extrapola: boolean; n_cliente: number; peso_cliente: number
  baseline_l: number; mc_litro?: number | null; uplift_p50?: number | null; pf_p50?: number | null; cn_p50?: number | null
  justificativa?: string | null
  /** Valor da ação (só vem da view de ações já criadas). */
  custo?: number | null
  /** Previsão refeita pelo modelo depois da criação da ação (decisão S5, 09/11/2026). */
  recalculada?: boolean | null
}

/** Perda em milhares arredondados, como a fala da demo: R$ 129 mil. */
const brlMil = (v: number) => `R$ ${inteiroBR(Math.round(v / 1000))} mil`

const acoes = (n: number) => `${n} ${n === 1 ? 'ação medida' : 'ações medidas'}`

const CONFIANCA: Record<Previsao['confianca'], { rotulo: string; tom: Tom }> = {
  alta: { rotulo: 'Confiança alta', tom: 'ok' },
  media: { rotulo: 'Confiança média', tom: 'neutro' },
  baixa: { rotulo: 'Confiança baixa', tom: 'atencao' },
}

/** Limite da regra aprovada: acima disso a ação exige justificativa e vai sinalizada. */
export const LIMITE_PREJUIZO = 0.5

export function FaixaRoi({ p, valor, rodape }: { p: Previsao; valor?: number; rodape?: ReactNode }) {
  const n = (x: number) => Number(x)
  const prejuizo = p.prob_negativo != null && n(p.prob_negativo) > LIMITE_PREJUIZO
  const conf = CONFIANCA[p.confianca] ?? CONFIANCA.media
  const prob = p.prob_negativo == null ? null : n(p.prob_negativo)
  // com P90 abaixo de zero, "100%" ao lado de "Confiança baixa" soa como certeza; a faixa inteira negativa diz o mesmo sem prometer precisão
  const faixaToda = n(p.p90) < 0
  const custoAcao = p.custo != null ? Number(valor ?? p.custo) : valor !== undefined ? valor : null
  const motivoBaixa = p.extrapola ? 'valor muito alto ou muito baixo frente à venda normal deste cliente, fora do que já foi medido' : `só ${acoes(p.n_cliente)} deste cliente`
  // a promessa de 8 em 10 vale para a faixa calibrada; com confiança baixa ela não se sustenta
  const leituraFaixa = p.confianca === 'baixa'
    ? 'com confiança baixa, use a faixa como ordem de grandeza'
    : 'em ações passadas, cerca de 8 em cada 10 resultados reais caíram em faixas como esta'
  return (
    <div className="flex flex-col gap-4">
      <ParRoi ingenuo={pct(p.ingenuo_p50, 0, true)} liquido={pct(p.p50, 0, true)} />
      {custoAcao !== null && n(p.p50) < 0 && (
        <Dica texto={explicar(faixaToda ? 'Perda provável na faixa' : 'Perda provável', 'acoes')}><p className="rounded-md bg-critico-bg p-3 text-[13px]">
          <b>Perda provável: <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p50))}</span></b>
          {faixaToda
            ? <> (de <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p90))}</span> a <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p10))}</span>); nem o cenário mais otimista da faixa se paga.</>
            : <>; o cenário mais otimista da faixa ainda se paga.</>}
        </p></Dica>
      )}
      {/* flex com base de 170 px: o último cartão cresce e ocupa a linha, sem buraco ao lado quando quebra */}
      <dl className="flex flex-wrap gap-3 [&>div]:flex-[1_1_170px]">
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes">Faixa provável do ROI líquido</Termo></dt>
          <dd className="num mt-1 text-[16px] font-semibold">{pct(p.p10, 0, true)} a {pct(p.p90, 0, true)}</dd>
          <dd className="text-[12px] text-tinta-3">{leituraFaixa}</dd>
        </div>
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes">Chance de prejuízo</Termo></dt>
          <dd className="mt-1"><StatusBadge tom={prob == null ? 'neutro' : prejuizo || faixaToda ? 'critico' : prob > 0.25 ? 'atencao' : 'ok'} dica={explicar(faixaToda ? 'Toda a faixa abaixo de zero' : 'Chance de prejuízo', 'acoes')}>{faixaToda ? 'Toda a faixa abaixo de zero' : prob == null ? 'n/d' : pct(prob, 0)}</StatusBadge></dd>
          <dd className="mt-1 text-[12px] text-tinta-3">ROI líquido abaixo de zero</dd>
        </div>
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes">Base da previsão</Termo></dt>
          <dd className="mt-1"><StatusBadge tom={conf.tom} contexto="acoes">{conf.rotulo}</StatusBadge></dd>
          <dd className="mt-1 text-[12px] text-tinta-3">{p.confianca === 'baixa' ? motivoBaixa : `${acoes(p.n_cliente)} deste cliente`}</dd>
        </div>
      </dl>
      {p.justificativa && <Dica texto={explicar('Justificativa de quem criou', 'acoes')}><p className="rounded-md bg-critico-bg p-3 text-[13px]"><b>Justificativa de quem criou:</b> {p.justificativa}</p></Dica>}
      {!p.justificativa && p.recalculada && prejuizo && (
        <Dica texto={explicar('Previsão refeita', 'acoes')}><p className="text-[12px] text-tinta-2">Previsão refeita pelo modelo depois que a ação foi criada; quem criou ainda não justificou a chance de prejuízo.</p></Dica>
      )}
      {rodape}
      {p.uplift_p50 != null && p.mc_litro != null && valor !== undefined && <Calculo p={p} valor={valor} />}
    </div>
  )
}

function Calculo({ p, valor }: { p: Previsao; valor: number }) {
  const b = Number(p.baseline_l)
  const ib = Number(p.uplift_p50) * b
  const pf = Number(p.pf_p50) * ib
  const cn = Number(p.cn_p50) * ib
  const mc = Number(p.mc_litro)
  return (
    <ComoCalculamos>
      <p>Mesma conta do ROI realizado, com cada parte prevista para este cliente (cenário central):</p>
      <Dica texto={explicar('Venda normal prevista', 'acoes')}><p>Venda normal prevista nos meses da ação = {litros(b)}: média dos 3 meses mais recentes sem ação e com venda, dentro dos 6 meses anteriores já fechados, ajustada pela época do ano.</p></Dica>
      <Dica texto={explicar('Venda extra bruta', 'acoes')}><p>Venda extra bruta ≈ {pct(p.uplift_p50, 0)} da venda normal = {litros(ib)} · − antecipação de compra nos 2 meses seguintes {pct(p.pf_p50, 0)} = {litros(pf)} · − canibalização {pct(p.cn_p50, 0)} = {litros(cn)}</p></Dica>
      <Dica texto={explicar('Margem e valor', 'acoes')}><p>Margem por litro {brlCentavos(mc)} · valor da ação R$ {inteiroBR(valor)}</p></Dica>
      <Dica texto={explicar('Modelo da previsão', 'acoes')}><p>Cada parte vem de um modelo treinado com as ações já medidas: tipo da ação, segmento, canal, época do ano, duração, tamanho da verba frente à venda normal e o histórico do próprio cliente ({pct(p.peso_cliente, 0)} da previsão vem do histórico deste cliente; o resto, de clientes parecidos).</p></Dica>
      <Dica texto={explicar('Erro da faixa', 'acoes')}><p>A faixa considera o quanto as previsões erraram em ações passadas, medidas mês a mês: a ação ocupa meses civis cheios, e ação curta fica diluída no mês.</p></Dica>
    </ComoCalculamos>
  )
}
