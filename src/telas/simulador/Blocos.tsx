/** Blocos de resultado do cenário: campanha (histograma e clientes que mudam), política e ações planejadas. */
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  CabecalhoCartao, Cartao, Carregando, EstadoVazio, LinkAcento, Nota, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela, cx, nomeSegmento,
} from '@/componentes/base'
import { PainelLateral } from '@/componentes/PainelLateral'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { brl, brlCentavos, data, inteiroBR, litros, pct, plural } from '@/lib/formato'
import { useSensibilidadeValor, type AcaoPlanejada, type ClienteMuda, type PrevisaoAcao, type ResultadoSim } from '@/dados/simulador'
import { Delta } from './comum'

const COR = { tinta: '#1D1B19', tinta3: '#736D66', linha: '#E8E3DC', grade: '#F0ECE6', acento: '#A94A24', claro: '#D69A80' }
const FAIXAS = Array.from({ length: 16 }, (_, i) => i * 0.1) // 0% a 150%+, de 10 em 10

function faixaDe(at: number): number {
  return Math.min(FAIXAS.length - 1, Math.max(0, Math.floor(at * 10 + 1e-9)))
}

/** "no 3º tri" a partir do nome da campanha; senão "na campanha". */
export function trimestreDe(nome: string): string {
  const m = /(\d)º tri/.exec(nome)
  return m ? `no ${m[1]}º tri` : 'na campanha'
}

/* ---------------------------------------------------------------- campanha */

export function BlocoCampanha({ r }: { r: ResultadoSim }) {
  const c = r.campanha
  const [faixa, setFaixa] = useState<number | null>(null)
  const [painel, setPainel] = useState<string | null>(null)
  const ativa = c.status === 'ativa'
  const pontos = r.alavancas?.pontos_meta ?? 0
  const metaNovaRel = (1 + (c.crescimento_pedido_novo ?? 0)) / (1 + (c.crescimento_pedido ?? 0))
  const hist = FAIXAS.map((f, i) => ({
    i, rotulo: i === FAIXAS.length - 1 ? '150%+' : `${Math.round(f * 100)}%`,
    clientes: (c.atingimento ?? []).filter((a) => faixaDe(a) === i).length,
  }))
  const mudam = c.mudam ?? []
  const saem = mudam.filter((m) => m.bate && !m.bate_novo)
  const entram = mudam.filter((m) => !m.bate && m.bate_novo)
  const rebateSaem = saem.reduce((s, m) => s + m.rebate, 0)
  const visiveis = faixa === null ? mudam : mudam.filter((m) => faixaDe(m.litros / m.meta) === faixa)
  const sel = mudam.find((m) => m.codigo === painel)
  const quem = ativa ? 'da projeção' : 'dos premiados'

  let titulo: string
  if (saem.length === 0 && entram.length === 0) titulo = ativa ? `Nenhum cliente muda de lado da meta; ${inteiroBR(c.bate)} seguem projetando bater` : `Nenhum cliente muda de lado da meta; ${inteiroBR(c.bate)} seguem premiados`
  else if (saem.length > 0) {
    const share = c.rebate > 0 ? rebateSaem / c.rebate : 0
    const alav = pontos !== 0 ? `Meta ${Math.abs(pontos)} ${Math.abs(pontos) === 1 ? 'ponto' : 'pontos'} ${pontos > 0 ? 'acima' : 'abaixo'}` : 'O cenário'
    titulo = `${alav} tira ${saem.length === 1 ? 'só 1 cliente' : `${inteiroBR(saem.length)} clientes`} ${quem}${share >= 0.1 ? `, mas ${saem.length === 1 ? 'ele leva' : 'eles levam'} ${pct(share)} do rebate` : ''}`
  } else titulo = `${plural(entram.length, 'cliente passa', 'clientes passam')} a bater a meta e o rebate sobe ${brl(c.rebate_novo - c.rebate)}`

  const colunas: Coluna<ClienteMuda>[] = [
    { id: 'cliente', header: 'Cliente', accessorFn: (m) => `${m.cliente} ${m.codigo}`, exportar: (m) => m.cliente,
      cell: ({ row: { original: m } }) => <span><b className="font-semibold">{m.cliente}</b><span className="num block text-[12px] text-tinta-3">{m.codigo} · {nomeSegmento(m.segmento)}</span></span> },
    { id: 'meta', header: 'Meta → nova', accessorKey: 'meta_nova', alinhar: 'direita', exportar: (m) => m.meta_nova,
      cell: ({ row: { original: m } }) => <span className="num text-[13px]">{litros(m.meta)} → {litros(m.meta_nova)}</span> },
    { id: 'litros', header: ativa ? 'Projeção' : 'Litros líquidos', accessorKey: 'litros', alinhar: 'direita', exportar: (m) => m.litros,
      cell: ({ row: { original: m } }) => <span className="num text-[13px]">{litros(m.litros)} <span className="text-tinta-3">({pct(m.litros / m.meta, 1)})</span></span> },
    { id: 'rebate', header: 'Rebate antes → depois', accessorFn: (m) => m.rebate_novo - m.rebate, alinhar: 'direita', exportar: (m) => m.rebate_novo - m.rebate,
      cell: ({ row: { original: m } }) => <span className="num flex flex-col items-end text-[13px]"><span>{brl(m.rebate)} → {brl(m.rebate_novo)}</span><Delta valor={m.rebate_novo - m.rebate} sentido="menor_melhor" /></span> },
    { id: 'situacao', header: 'Situação', accessorFn: (m) => (m.acelera ? 'Acelera' : m.bate_novo ? 'Entra' : 'Sai'), exportar: (m) => (m.acelera ? 'Acelera' : m.bate_novo ? 'Entra' : 'Sai'),
      cell: ({ row: { original: m } }) => m.acelera ? <StatusBadge tom="info" contexto="programa-simulador">Acelera até a nova</StatusBadge>
        : m.bate && !m.bate_novo ? <StatusBadge tom="atencao" contexto="programa-simulador">Sai da meta</StatusBadge>
          : !m.bate && m.bate_novo ? <StatusBadge tom="ok" contexto="programa-simulador">Entra na meta</StatusBadge> : <StatusBadge tom="neutro" contexto="programa-simulador">Taxa muda</StatusBadge> },
  ]

  return (
    <Cartao rotulo="Campanha no cenário">
      <CabecalhoCartao titulo={titulo} dica={explicar('Campanha no cenário', 'programa-simulador')}
        sub={`${c.nome} · ${ativa ? `projeção linear até ${data(c.fim)}, fora da cascata de jan a out` : `apurada em ${data(c.fim)}${c.na_cascata ? ', entra em Acordos Comerciais' : ', fora do período base'}`}`} />
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        {[
          ['Clientes que batem', `${inteiroBR(c.bate)} → ${inteiroBR(c.bate_novo)}`, <Delta key="d" valor={c.bate_novo - c.bate} formato="num" sentido="neutro" zero="mesmos" />],
          [ativa ? 'Rebate projetado' : 'Rebate da campanha', `${brl(c.rebate)} → ${brl(c.rebate_novo)}`, <Delta key="d" valor={c.delta} sentido="menor_melhor" />],
          ['Custo por litro incremental', `${c.custo_litro === null ? 'n/d' : brlCentavos(c.custo_litro)} → ${c.custo_litro_novo === null ? 'n/d' : brlCentavos(c.custo_litro_novo)}`, null],
          ['Deadweight dos premiados', `${pct(c.deadweight, 1)} → ${pct(c.deadweight_novo, 1)}`, null],
        ].map(([r1, v, d]) => (
          <Dica key={String(r1)} texto={explicar(String(r1), 'programa-simulador')}>
            <div className="rounded-md bg-superficie-2 p-3">
              <span className="text-[12px] font-medium text-tinta-2">{r1}</span>
              <div className="num text-[16px] font-semibold">{v}</div>{d}
            </div>
          </Dica>
        ))}
      </div>
      <div className="flex flex-col gap-6">
        <div>
          <h3 className="mb-2 text-[14px]"><Termo contexto="programa-simulador">Distribuição de atingimento (litros ÷ meta atual)</Termo></h3>
          <VerComoTabela tabela={<TabelaSimples contexto="programa-simulador" cabecalho={['Atingimento', 'Clientes']} linhas={hist.map((h) => [h.rotulo, h.clientes])} />}>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hist} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}
                  onClick={(e) => { const i = e?.activeTooltipIndex; if (typeof i === 'number') setFaixa((f) => (f === i ? null : i)) }}>
                  <CartesianGrid stroke={COR.grade} vertical={false} />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 10, fill: COR.tinta3 }} tickLine={false} axisLine={{ stroke: COR.linha }} interval={2} />
                  <YAxis tick={{ fontSize: 11, fill: COR.tinta3 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                  <Tooltip cursor={{ fill: 'rgba(29,27,25,0.04)' }} formatter={(v: number) => [`${v} clientes`, 'Atingimento']} />
                  <ReferenceLine x="100%" stroke={COR.tinta} strokeDasharray="3 3" label={{ value: 'meta atual', position: 'top', fontSize: 11, fill: COR.tinta }} />
                  {Math.abs(metaNovaRel - 1) > 0.005 && (
                    <ReferenceLine x={hist[faixaDe(metaNovaRel)]?.rotulo} stroke={COR.acento} label={{ value: 'meta nova', position: 'insideTopRight', fontSize: 11, fill: COR.acento }} />
                  )}
                  <Bar dataKey="clientes" radius={[3, 3, 0, 0]} isAnimationActive={false} cursor="pointer">
                    {hist.map((h) => <Cell key={h.i} fill={h.i >= 10 ? COR.tinta : COR.claro} fillOpacity={faixa === null || faixa === h.i ? 1 : 0.35} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </VerComoTabela>
          <Nota>Barras escuras: clientes na meta atual. A meta nova é a média da campanha ({pct(metaNovaRel - 1, 1, true)} sobre a meta atual); cada cliente tem a sua.</Nota>
        </div>
        <div>
          <h3 className="mb-2 text-[14px]"><Termo contexto="programa-simulador">Clientes que mudam</Termo> {faixa !== null && <button type="button" className="link-acento ml-2" onClick={() => setFaixa(null)}>Ver todas as faixas</button>}</h3>
          <TabelaDados contexto="programa-simulador" dados={visiveis} colunas={colunas} rotulo="Clientes que mudam de lado da meta" arquivo="simulador-clientes" busca={visiveis.length > 8} porPagina={8}
            aoClicarLinha={(m) => setPainel(m.codigo)}
            vazio={<EstadoVazio titulo="Nenhum cliente muda nesta faixa." texto="Mude a faixa de meta ou a taxa para ver quem é afetado." />} />
        </div>
      </div>
      {sel && (
        <PainelLateral key={sel.codigo} aberto aoFechar={() => setPainel(null)} titulo={sel.cliente} sub={<>{sel.codigo} · <SeloSegmento codigo={sel.segmento} /></>}>
          <TabelaSimples contexto="programa-sim-cliente" cabecalho={['', 'Plano atual', 'Cenário']} linhas={[
            ['Meta', litros(sel.meta), litros(sel.meta_nova)],
            [ativa ? 'Projeção' : 'Litros líquidos', litros(sel.litros), litros(sel.acelera ? sel.meta_nova : sel.litros)],
            ['Mesmo tri do ano anterior', litros(sel.ano_anterior), litros(sel.ano_anterior)],
            ['Atingimento', pct(sel.litros / sel.meta, 1), pct((sel.acelera ? sel.meta_nova : sel.litros) / sel.meta_nova, 1)],
            ['Rebate', brl(sel.rebate), brl(sel.rebate_novo)],
          ]} />
          {sel.acelera && <Nota>Este cliente está entre os que aceleram até a nova meta pela reação de volume declarada no cenário.</Nota>}
          <LinkAcento para={`/clientes/${sel.codigo}`}>Abrir a ficha do cliente</LinkAcento>
        </PainelLateral>
      )}
    </Cartao>
  )
}

/* ---------------------------------------------------------------- política */

export function BlocoPolitica({ r }: { r: ResultadoSim }) {
  const segs = (r.politica.segmentos ?? []).filter((s) => Math.abs(s.delta) >= 0.5 || s.desconto_novo !== s.desconto_atual)
  const principal = [...segs].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0]
  const comMargem = segs.some((s) => s.margem_litro !== null)
  if (!principal) return null
  const pp = (principal.desconto_novo - principal.desconto_atual) * 100
  const volume = principal.litros_equilibrio && principal.litros ? principal.litros_equilibrio / principal.litros : null
  const alav = `${nomeSegmento(principal.segmento)} ${pp > 0 ? '+' : '−'}${Math.abs(pp).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ponto${Math.abs(pp) < 2 ? '' : 's'}`
  const titulo = principal.delta > 0
    ? `${alav} custa ${brl(principal.delta)}${volume !== null ? ` e se paga com ${pct(volume, 1)} a mais de volume` : ''}`
    : `${alav} devolve ${brl(-principal.delta)} à receita líquida`
  const noTeto = segs.reduce((s, x) => s + x.clientes_no_teto, 0)
  return (
    <Cartao rotulo="Política no cenário">
      <CabecalhoCartao titulo={titulo} dica={explicar('Política no cenário', 'programa-simulador')} sub={`Desconto base por segmento, receita bruta de ${data(r.periodo.inicio)} a ${data(r.periodo.fim)} com o segmento de cada trimestre`} />
      <TabelaSimples contexto="programa-politica" cabecalho={comMargem
        ? ['Segmento', 'Desconto base', 'Receita bruta', 'Custo do cenário', 'Clientes', 'Margem por litro', 'Litros para se pagar']
        : ['Segmento', 'Desconto base', 'Receita bruta', 'Custo do cenário', 'Clientes']}
        linhas={segs.map((s) => {
          const base = [nomeSegmento(s.segmento), `${pct(s.desconto_atual, 1)} → ${pct(s.desconto_novo, 1)}`, brl(s.receita_bruta), brl(s.delta, { sinal: true }), inteiroBR(s.clientes)]
          return comMargem ? [...base, `${brlCentavos(s.margem_litro)} → ${brlCentavos(s.margem_litro_nova)}`,
            s.litros_equilibrio ? `${litros(s.litros_equilibrio)} (${pct(s.litros_equilibrio / s.litros, 1)})` : 'n/d'] : base
        })} />
      <div className="mt-4 flex flex-wrap gap-3 text-[14px]">
        <StatusBadge tom={r.politica.skus_abaixo_piso_novo > r.politica.skus_abaixo_piso ? 'critico' : 'ok'} dica={explicar('SKUs abaixo do piso', 'programa-simulador')}>
          SKUs abaixo do piso de 25%: {inteiroBR(r.politica.skus_abaixo_piso)} → {inteiroBR(r.politica.skus_abaixo_piso_novo)}
        </StatusBadge>
        {noTeto > 0 && <StatusBadge tom="atencao" dica={explicar('Clientes no teto', 'programa-simulador')}>{plural(noTeto, 'cliente bate', 'clientes batem')} no teto de 9%; o aumento não chega inteiro a eles</StatusBadge>}
      </div>
      {!comMargem && <Nota>Margem por litro e ponto de equilíbrio aparecem só para os perfis que veem custo e margem.</Nota>}
    </Cartao>
  )
}

/* ---------------------------------------------------------------- ações planejadas */

/** Faixa P10 a P90 do ROI líquido, com o zero marcado e o P50 em destaque. */
export function FaixaRoi({ p10, p50, p90, rotulo }: { p10: number; p50: number; p90: number; rotulo: string }) {
  const min = Math.min(-1, p10)
  const max = Math.max(1, p90)
  const pos = (v: number) => `${((v - min) / (max - min)) * 100}%`
  return (
    <Dica texto={explicar('Faixa do ROI', 'programa-simulador')}>
    <div role="img" aria-label={rotulo} className="relative my-2 h-3 w-full min-w-[140px] rounded-full bg-superficie-2">
      <span className={cx('absolute inset-y-0 rounded-full', p90 < 0 ? 'bg-critico/50' : p10 > 0 ? 'bg-ok/50' : 'bg-tinta-3/40')} style={{ left: pos(p10), width: `calc(${pos(p90)} - ${pos(p10)})` }} />
      <span className="absolute -bottom-1 -top-1 w-px bg-tinta" style={{ left: pos(0) }} />
      <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-papel bg-tinta" style={{ left: pos(p50) }} />
    </div>
    </Dica>
  )
}

const CONF: Record<string, { tom: 'ok' | 'atencao' | 'critico'; texto: string }> = {
  alta: { tom: 'ok', texto: 'Confiança alta' }, media: { tom: 'atencao', texto: 'Confiança média' }, baixa: { tom: 'critico', texto: 'Confiança baixa' },
}
const FRACOES = [1, 0.5, 1 / 3, 1 / 6]
/** Chance de prejuízo em % inteiro, meio para cima (0,565 → 57%). */
const pctProb = (v: number | null) => (v === null ? 'n/d' : pct(Math.round(v * 1000) / 1000 + 1e-9))

export function BlocoAcoes({ r }: { r: ResultadoSim }) {
  const ok = r.acoes.filter((a) => !a.erro)
  const maior = [...ok].sort((a, b) => b.valor - a.valor)[0]
  const acaoMaior: AcaoPlanejada | null = useMemo(() => maior && maior.cliente_codigo && maior.tipo && maior.familia && maior.inicio && maior.fim
    ? { cliente: maior.cliente_codigo, tipo: maior.tipo, familia: maior.familia, valor: maior.valor, inicio: maior.inicio, fim: maior.fim } : null,
  [maior?.cliente_codigo, maior?.tipo, maior?.familia, maior?.valor, maior?.inicio, maior?.fim]) // eslint-disable-line react-hooks/exhaustive-deps
  const sens = useSensibilidadeValor(acaoMaior, FRACOES)
  const menor = sens.data?.[FRACOES.length - 1] ?? null

  let titulo = 'ROI previsto das ações planejadas'
  if (maior && maior.prob_negativo !== null) {
    const nome = `${maior.tipo_nome?.replace(' Marketing', '')} de ${brl(maior.valor)} em ${maior.cliente}`
    titulo = maior.prob_negativo >= 0.5
      ? `${nome} perde dinheiro em ${pctProb(maior.prob_negativo)} das simulações${menor && menor.prob_negativo !== null
        ? (pctProb(menor.prob_negativo) === pctProb(maior.prob_negativo)
          ? `; mesmo com ${brl(menor.valor)} a chance segue em ${pctProb(menor.prob_negativo)}`
          : `; com ${brl(menor.valor)} a chance cai para ${pctProb(menor.prob_negativo)}`)
        : ''}`
      : `${nome} dá lucro em ${pct(1 - maior.prob_negativo)} das simulações (ROI líquido P50 ${pct(maior.p50, 1, true)})`
  }

  return (
    <Cartao rotulo="Ações planejadas no cenário">
      <CabecalhoCartao titulo={titulo} dica={explicar('Ações planejadas no cenário', 'programa-simulador')} sub="ROI líquido previsto por ação: faixa P10 a P90, ponto no P50, traço no zero · ações futuras ficam fora da cascata de jan a out" />
      <ul className="flex flex-col divide-y divide-linha">
        {r.acoes.map((a) => (
          <li key={a.ordem} className="grid gap-3 py-3 lg:grid-cols-[minmax(200px,1.2fr)_1.4fr_auto]">
            <span className="min-w-0 text-[14px]"><b className="font-semibold">{a.cliente}</b><span className="num block text-[12px] text-tinta-3">{a.cliente_codigo} · {a.tipo_nome} · {a.familia} · {brl(a.valor)} · {data(a.inicio)} a {data(a.fim)}</span></span>
            {a.erro ? <p className="text-[13px] text-critico lg:col-span-2">{a.erro} Esta ação fica fora da soma.</p> : (
              <>
                <span>
                  <FaixaRoi p10={a.p10 ?? 0} p50={a.p50 ?? 0} p90={a.p90 ?? 0} rotulo={`ROI líquido de ${pct(a.p10, 1, true)} a ${pct(a.p90, 1, true)}, P50 ${pct(a.p50, 1, true)}`} />
                  <Dica texto={explicar('P10, P50 e P90', 'programa-simulador')}><span className="num flex justify-between text-[12px] text-tinta-3"><span>P10 {pct(a.p10, 1, true)}</span><b className={cx('text-tinta', (a.p50 ?? 0) < 0 && 'text-critico')}>P50 {pct(a.p50, 1, true)}</b><span>P90 {pct(a.p90, 1, true)}</span></span></Dica>
                </span>
                <span className="flex flex-wrap items-start gap-1.5 lg:max-w-[260px]">
                  <Dica texto={explicar('Ingênuo e chance de prejuízo', 'programa-simulador')}><span className="num text-[13px]">Ingênuo {pct(a.ingenuo, 1, true)} · prejuízo em {pctProb(a.prob_negativo)}</span></Dica>
                  {a.confianca && <StatusBadge tom={CONF[a.confianca].tom} contexto="programa-simulador">{CONF[a.confianca].texto}</StatusBadge>}
                  {a.extrapola && <StatusBadge tom="atencao" contexto="programa-simulador">Fora da faixa já observada</StatusBadge>}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {r.carteira && r.acoes.length > 1 && (
        <div className="mt-3 rounded-md bg-superficie-2 p-4">
          <h3 className="text-[14px]"><Termo dica={explicar('Carteira', 'programa-simulador')}>Carteira: {plural(ok.length, 'ação', 'ações')}, {brl(r.carteira.valor)}</Termo></h3>
          <FaixaRoi p10={r.carteira.p10 ?? 0} p50={r.carteira.p50 ?? 0} p90={r.carteira.p90 ?? 0} rotulo="Faixa do ROI líquido da carteira" />
          <Dica texto={explicar('Carteira', 'programa-simulador')}><p className="num text-[13px] text-tinta-2">ROI líquido P50 {pct(r.carteira.p50, 1, true)} (P10 {pct(r.carteira.p10, 1, true)}, P90 {pct(r.carteira.p90, 1, true)}) · prejuízo em {pct(r.carteira.prob_negativo)} das simulações</p></Dica>
        </div>
      )}
      {acaoMaior && (
        <div className="mt-5">
          <h3 className="mb-2 text-[14px]"><Termo contexto="programa-simulador">A maior ação com outros valores</Termo></h3>
          {sens.isLoading ? <Carregando texto="Calculando a mesma ação com outros valores" /> : sens.error ? <p className="text-[13px] text-critico">Não conseguimos calcular a sensibilidade agora.</p> : (
            <TabelaSimples contexto="programa-sens" cabecalho={['Valor', 'ROI líquido P50', 'P10 a P90', 'Ingênuo', 'Chance de prejuízo', 'Margem incremental líquida (P50)']}
              linhas={(sens.data ?? []).filter((x): x is PrevisaoAcao => Boolean(x)).map((x) => [
                brl(x.valor), pct(x.p50, 1, true), `${pct(x.p10, 1, true)} a ${pct(x.p90, 1, true)}`, pct(x.ingenuo, 1, true), pctProb(x.prob_negativo),
                brl((x.valor ?? 0) * (1 + (x.p50 ?? 0))),
              ])} />
          )}
          <Nota>Margem incremental líquida no P50 = valor × (1 + ROI líquido). Ex.: {brl(maior.valor)} × (1 {(maior.p50 ?? 0) < 0 ? '−' : '+'} {pct(Math.abs(maior.p50 ?? 0), 1)}) = {brl(maior.valor * (1 + (maior.p50 ?? 0)))}; {(maior.p50 ?? 0) < 0 ? `prejuízo de ${brl(-maior.valor * (maior.p50 ?? 0))}` : `lucro de ${brl(maior.valor * (maior.p50 ?? 0))}`}.</Nota>
        </div>
      )}
    </Cartao>
  )
}
