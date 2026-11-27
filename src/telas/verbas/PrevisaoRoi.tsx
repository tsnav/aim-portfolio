/**
 * ROI previsto com faixa: valor provável, faixa de 80%, chance de
 * prejuízo e confiança. Usado no formulário de criação, na aprovação e no acompanhamento da ação.
 */
import type { ReactNode } from 'react'
import { ComoCalculamos, ParRoi, StatusBadge, type Tom } from '@/componentes/base'
import { brlCentavos, inteiroBR, litros, pct } from '@/lib/formato'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'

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
const brlMil = (v: number) => tr(`R$ ${inteiroBR(Math.round(v / 1000))} mil`, `R$ ${inteiroBR(Math.round(v / 1000))}K`)

const acoes = (n: number) => tr(`${n} ${n === 1 ? 'ação medida' : 'ações medidas'}`, `${n} ${n === 1 ? 'measured action' : 'measured actions'}`)

const CONFIANCA: Record<Previsao['confianca'], { rotulo: string; tom: Tom }> = {
  alta: { rotulo: tr('Confiança alta', 'High confidence'), tom: 'ok' },
  media: { rotulo: tr('Confiança média', 'Medium confidence'), tom: 'neutro' },
  baixa: { rotulo: tr('Confiança baixa', 'Low confidence'), tom: 'atencao' },
}

/** Rótulos em português da confiança: chave da dica no glossário. */
const PT_CONFIANCA: Record<Previsao['confianca'], string> = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' }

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
  const motivoBaixa = p.extrapola
    ? tr('valor muito alto ou muito baixo frente à venda normal deste cliente, fora do que já foi medido', "amount far above or below this customer's normal sales, outside what has been measured")
    : tr(`só ${acoes(p.n_cliente)} deste cliente`, `only ${acoes(p.n_cliente)} for this customer`)
  // a promessa de 8 em 10 vale para a faixa calibrada; com confiança baixa ela não se sustenta
  const leituraFaixa = p.confianca === 'baixa'
    ? tr('com confiança baixa, use a faixa como ordem de grandeza', 'with low confidence, read the range as an order of magnitude')
    : tr('em ações passadas, cerca de 8 em cada 10 resultados reais caíram em faixas como esta', 'in past actions, about 8 in 10 actual results fell within ranges like this one')
  return (
    <div className="flex flex-col gap-4">
      <ParRoi ingenuo={pct(p.ingenuo_p50, 0, true)} liquido={pct(p.p50, 0, true)} />
      {custoAcao !== null && n(p.p50) < 0 && (
        <Dica texto={explicar(faixaToda ? 'Perda provável na faixa' : 'Perda provável', 'acoes')}><p className="rounded-md bg-critico-bg p-3 text-[13px]">
          <b>{tr('Perda provável', 'Likely loss')}: <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p50))}</span></b>
          {EN
            ? faixaToda
              ? <> (from <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p90))}</span> to <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p10))}</span>); not even the most optimistic scenario in the range pays off.</>
              : <>; the most optimistic scenario in the range still pays off.</>
            : faixaToda
              ? <> (de <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p90))}</span> a <span className="num whitespace-nowrap">{brlMil(custoAcao * -n(p.p10))}</span>); nem o cenário mais otimista da faixa se paga.</>
              : <>; o cenário mais otimista da faixa ainda se paga.</>}
        </p></Dica>
      )}
      {/* flex com base de 170 px: o último cartão cresce e ocupa a linha, sem buraco ao lado quando quebra */}
      <dl className="flex flex-wrap gap-3 [&>div]:flex-[1_1_170px]">
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes" dica={explicar('Faixa provável do ROI líquido', 'acoes')}>{tr('Faixa provável do ROI líquido', 'Likely net ROI range (80% interval)')}</Termo></dt>
          <dd className="num mt-1 text-[16px] font-semibold">{pct(p.p10, 0, true)} {tr('a', 'to')} {pct(p.p90, 0, true)}</dd>
          <dd className="text-[12px] text-tinta-3">{leituraFaixa}</dd>
        </div>
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes" dica={explicar('Chance de prejuízo', 'acoes')}>{tr('Chance de prejuízo', 'Chance of loss')}</Termo></dt>
          <dd className="mt-1"><StatusBadge tom={prob == null ? 'neutro' : prejuizo || faixaToda ? 'critico' : prob > 0.25 ? 'atencao' : 'ok'} dica={explicar(faixaToda ? 'Toda a faixa abaixo de zero' : 'Chance de prejuízo', 'acoes')}>{faixaToda ? tr('Toda a faixa abaixo de zero', 'Entire range below zero') : prob == null ? tr('n/d', 'n/a') : pct(prob, 0)}</StatusBadge></dd>
          <dd className="mt-1 text-[12px] text-tinta-3">{tr('ROI líquido abaixo de zero', 'Net ROI below zero')}</dd>
        </div>
        <div className="rounded-md bg-superficie-2 p-3">
          <dt className="text-[12px] font-medium text-tinta-2"><Termo contexto="acoes" dica={explicar('Base da previsão', 'acoes')}>{tr('Base da previsão', 'Forecast basis')}</Termo></dt>
          <dd className="mt-1"><StatusBadge tom={conf.tom} contexto="acoes" dica={explicar(PT_CONFIANCA[p.confianca] ?? PT_CONFIANCA.media, 'acoes')}>{conf.rotulo}</StatusBadge></dd>
          <dd className="mt-1 text-[12px] text-tinta-3">{p.confianca === 'baixa' ? motivoBaixa : tr(`${acoes(p.n_cliente)} deste cliente`, `${acoes(p.n_cliente)} for this customer`)}</dd>
        </div>
      </dl>
      {p.justificativa && <Dica texto={explicar('Justificativa de quem criou', 'acoes')}><p className="rounded-md bg-critico-bg p-3 text-[13px]"><b>{tr('Justificativa de quem criou', "Requester's justification")}:</b> {p.justificativa}</p></Dica>}
      {!p.justificativa && p.recalculada && prejuizo && (
        <Dica texto={explicar('Previsão refeita', 'acoes')}><p className="text-[12px] text-tinta-2">{tr('Previsão refeita pelo modelo depois que a ação foi criada; quem criou ainda não justificou a chance de prejuízo.', 'The model re-ran the forecast after the action was created; the creator has not yet justified the chance of loss.')}</p></Dica>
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
      <p>{tr('Mesma conta do ROI realizado, com cada parte prevista para este cliente (cenário central):', 'Same calculation as actual ROI, with each part forecast for this customer (base case):')}</p>
      <Dica texto={explicar('Venda normal prevista', 'acoes')}><p>{EN ? `Forecast baseline (normal volume) in the action months = ${litros(b)}: average of the 3 most recent months with sales and no action, within the previous 6 closed months, adjusted for seasonality.` : <>Venda normal prevista nos meses da ação = {litros(b)}: média dos 3 meses mais recentes sem ação e com venda, dentro dos 6 meses anteriores já fechados, ajustada pela época do ano.</>}</p></Dica>
      <Dica texto={explicar('Venda extra bruta', 'acoes')}><p>{EN ? `Gross incremental ≈ ${pct(p.uplift_p50, 0)} of baseline = ${litros(ib)} · − pull-forward in the following 2 months ${pct(p.pf_p50, 0)} = ${litros(pf)} · − cannibalization ${pct(p.cn_p50, 0)} = ${litros(cn)}` : <>Venda extra bruta ≈ {pct(p.uplift_p50, 0)} da venda normal = {litros(ib)} · − antecipação de compra nos 2 meses seguintes {pct(p.pf_p50, 0)} = {litros(pf)} · − canibalização {pct(p.cn_p50, 0)} = {litros(cn)}</>}</p></Dica>
      <Dica texto={explicar('Margem e valor', 'acoes')}><p>{tr('Margem por litro', 'Margin per liter')} {brlCentavos(mc)} · {tr('valor da ação', 'action amount')} R$ {inteiroBR(valor)}</p></Dica>
      <Dica texto={explicar('Modelo da previsão', 'acoes')}><p>{EN ? `Each part comes from a model trained on actions already measured: action type, tier, channel, season, duration, allowance size relative to baseline, and the customer's own history (${pct(p.peso_cliente, 0)} of the forecast comes from this customer's history; the rest, from similar customers).` : <>Cada parte vem de um modelo treinado com as ações já medidas: tipo da ação, segmento, canal, época do ano, duração, tamanho da verba frente à venda normal e o histórico do próprio cliente ({pct(p.peso_cliente, 0)} da previsão vem do histórico deste cliente; o resto, de clientes parecidos).</>}</p></Dica>
      <Dica texto={explicar('Erro da faixa', 'acoes')}><p>{tr('A faixa considera o quanto as previsões erraram em ações passadas, medidas mês a mês: a ação ocupa meses civis cheios, e ação curta fica diluída no mês.', 'The range reflects how far forecasts missed in past actions, measured month by month: an action spans full calendar months, so a short action is diluted within its month.')}</p></Dica>
    </ComoCalculamos>
  )
}
