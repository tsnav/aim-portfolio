/** Verbas · ROI histórico (6.14): "Quais ações se pagaram de verdade?". Sempre ingênuo ao lado do líquido. */
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { AlertTriangle } from 'lucide-react'
import { CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Chip, ComoCalculamos, Erro, EstadoVazio, GradeKpis, KpiCard, LinkAcento, TabelaSimples, VerComoTabela } from '@/componentes/base'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { todasAsLinhas, useConsulta, useKpisDiretoria, type RoiLinha } from '@/dados/consulta'
import { supabase } from '@/lib/supabase'
import { brl, dataCurta, inteiroBR, mesAno, pct } from '@/lib/formato'
import { HOJE, PERIODO_FIM, PERIODO_INICIO, inicioDoMes } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { veTudo } from '@/lib/perfis'
import { Migalhas } from '@/shell/Layout'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'

/** A janela de antecipação (2 meses seguintes) está fechada: o 1º dia do 3º mês depois do fim já passou. */
function pfFechado(fim: string): boolean {
  return inicioDoMes(fim, 3) <= HOJE
}

export default function RoiHistorico() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const tipo = params.get('tipo')
  const kpis = useKpisDiretoria()
  const q = useConsulta(['roi-todos'], () => todasAsLinhas<RoiLinha>((de, ate) => supabase.from('v_f4_roi').select('*').order('acao_id').range(de, ate)))

  const doPeriodo = useMemo(() => (q.data ?? []).filter((r) => r.logica === 'L1' && r.fim >= PERIODO_INICIO && r.fim <= PERIODO_FIM && pfFechado(r.fim)), [q.data])
  const filtradas = useMemo(() => doPeriodo.filter((r) => !tipo || r.tipo_verba === tipo), [doPeriodo, tipo])
  const destruiram = useMemo(() => filtradas.filter((r) => Number(r.roi_liquido) < 0).map((r) => ({ ...r, perda: Number(r.custo) - Number(r.mi_liquida) })), [filtradas])

  const colunas = useMemo<Coluna<RoiLinha & { perda: number }>[]>(() => [
    { id: 'acao', header: tr('Ação', 'Action'), dica: explicar('Ação', 'acoes-roi'), accessorKey: 'codigo', exportar: (r) => r.codigo, cell: ({ row: { original: r } }) => <span><b className="num">{r.codigo}</b> {r.tipo_nome}</span> },
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', 'acoes-roi'), accessorKey: 'cliente', exportar: (r) => r.cliente },
    { id: 'quando', header: tr('Período', 'Period'), dica: explicar('Período', 'acoes-roi'), accessorKey: 'fim', cell: ({ row: { original: r } }) => (mesAno(r.inicio) === mesAno(r.fim) ? mesAno(r.fim) : tr(`${mesAno(r.inicio)} a ${mesAno(r.fim)}`, `${mesAno(r.inicio)} to ${mesAno(r.fim)}`)) },
    { id: 'custo', header: tr('Custo', 'Cost'), dica: explicar('Custo', 'acoes-roi'), accessorFn: (r) => Number(r.custo), alinhar: 'direita', exportar: (r) => r.custo, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'ing', header: tr('Ingênuo', 'Naive ROI'), dica: explicar('Ingênuo', 'acoes-roi'), accessorFn: (r) => Number(r.roi_ingenuo), alinhar: 'direita', exportar: (r) => r.roi_ingenuo, cell: ({ getValue }) => <span className="text-tinta-2">{pct(getValue() as number, 0, true)}</span> },
    { id: 'liq', header: tr('Líquido', 'Net ROI'), dica: explicar('Líquido', 'acoes-roi'), accessorFn: (r) => Number(r.roi_liquido), alinhar: 'direita', exportar: (r) => r.roi_liquido, cell: ({ getValue }) => <b className="text-critico">{pct(getValue() as number, 0, true)}</b> },
    { id: 'perda', header: tr('Valor destruído', 'Value destroyed'), dica: explicar('Valor destruído', 'acoes-roi'), accessorFn: (r) => r.perda, alinhar: 'direita', exportar: (r) => r.perda, cell: ({ getValue }) => brl(-(getValue() as number)) },
  ], [])

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  // Quem vê tudo usa o KPI consolidado; espera a consulta para não piscar o número do recorte local
  const usaKpi = veTudo(perfil.papel)
  if (q.isLoading || (usaKpi && kpis.isLoading)) return <Carregando />
  if (!q.data) return <EstadoVazio titulo={tr('Sem dados para o período', 'No data for the period')} />
  if (doPeriodo.length === 0) return <EstadoVazio titulo={tr('Nenhuma ação com ROI fechado no período', 'No actions with closed ROI in the period')} texto={tr('Aparecem aqui as ações de ROI incremental terminadas de jan a out 2026 com os 2 meses seguintes já fechados.', 'Incremental-ROI actions that ended from Jan to Oct 2026, with the following 2 months already closed, appear here.')} />
  const ga = doPeriodo.filter((r) => r.grupo === 'promocao')
  const custoGa = ga.reduce((s, r) => s + Number(r.custo), 0)
  // Custo zero não tem ROI: mostramos "n/d" em vez de −100%
  const roiLocal = (campo: 'mi_ingenua' | 'mi_liquida') => (custoGa > 0 ? ga.reduce((s, r) => s + Number(r[campo]), 0) / custoGa - 1 : null)
  const ingGa = usaKpi && kpis.data ? Number(kpis.data.roi_ga_ingenuo) : roiLocal('mi_ingenua')
  const liqGa = usaKpi && kpis.data ? Number(kpis.data.roi_ga_liquido) : roiLocal('mi_liquida')
  const roiTexto = (v: number | null) => (v === null ? tr('n/d', 'n/a') : pct(v, 0, true))
  // a maior ação que parecia ao menos dobrar o investimento (ingênuo ≥ +100%) e destruiu valor
  const pior = destruiram.filter((r) => Number(r.roi_ingenuo) >= 1).sort((a, b) => Number(b.custo) - Number(a.custo))[0]
  const tipos = [...new Set(doPeriodo.map((r) => r.tipo_verba))]
  const porTipo = tipos.map((t) => {
    const l = doPeriodo.filter((r) => r.tipo_verba === t)
    const c = l.reduce((s, r) => s + Number(r.custo), 0)
    const ing = c > 0 ? l.reduce((s, r) => s + Number(r.mi_ingenua), 0) / c - 1 : null
    const liq = c > 0 ? l.reduce((s, r) => s + Number(r.mi_liquida), 0) / c - 1 : null
    return { t, nome: l[0].tipo_nome, grupo: l[0].grupo, ing, liq, n: l.length }
  }).sort((a, b) => (b.ing ?? -Infinity) - (a.ing ?? -Infinity))
  const temCs = porTipo.some((p) => p.grupo === 'acordos')
  const maxAbs = Math.max(...porTipo.map((p) => Math.abs(p.ing ?? 0)), 0.01)
  const pontos = filtradas.map((r) => ({ x: Number(r.roi_ingenuo) * 100, y: Number(r.roi_liquido) * 100, z: Number(r.custo), codigo: r.codigo, cliente: r.cliente, tipo: r.tipo_nome }))
  const destaque = pontos.filter((p) => p.codigo === pior?.codigo)

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('ROI histórico', 'ROI history') }]} />
      <CabecalhoPagina titulo={tr('ROI histórico', 'ROI history')} pergunta={tr('Quais ações se pagaram de verdade?', 'Which actions really paid off?')}
        extra={<Dica texto={explicar('Base do ROI histórico', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">{tr('Ações com ROI medido, terminadas de jan a out 2026 com os 2 meses seguintes (janela de antecipação de compra) já fechados.', 'Actions with measured ROI that ended from Jan to Oct 2026, with the following 2 months (pull-forward window) already closed.')}</p></Dica>} />
      <GradeKpis colunas={3}>
        <KpiCard contexto="acoes" dica={explicar('ROI ingênuo (Promoção e Ativação)', 'acoes')} rotulo={tr('ROI ingênuo (Promoção e Ativação)', 'Naive ROI (Promotion & Activation)')} valor={roiTexto(ingGa)} comparacao={tr('o que parece', 'at face value')} />
        <KpiCard contexto="acoes" dica={explicar('ROI líquido (Promoção e Ativação)', 'acoes')} rotulo={tr('ROI líquido (Promoção e Ativação)', 'Net ROI (Promotion & Activation)')} valor={roiTexto(liqGa)} destaque comparacao={tr('o que é, depois de antecipação de compra e canibalização', 'after pull-forward and cannibalization')} />
        <KpiCard contexto="acoes" dica={explicar('Ações que destruíram valor', 'acoes')} rotulo={tr('Ações que destruíram valor', 'Actions that destroyed value')} valor={inteiroBR(destruiram.length)} rodapeTom="critico" comparacao={<><AlertTriangle aria-hidden className="h-[15px] w-[15px]" />{tr('ROI líquido abaixo de 0', 'Net ROI below 0')} · {brl(destruiram.reduce((s, r) => s + r.perda, 0))} {tr('perdidos', 'lost')}</>} />
      </GradeKpis>

      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Cartao rotulo={tr('Ingênuo contra líquido', 'Naive vs. Net ROI')}>
          <CabecalhoCartao dica={explicar('Ingênuo contra líquido', 'acoes')} titulo={pior ? tr(`A maior ação que parecia mais que dobrar o investimento (ROI ingênuo ${pct(pior.roi_ingenuo, 0, true)}) perdeu dinheiro`, `The largest action that seemed to more than double its investment (Naive ROI ${pct(pior.roi_ingenuo, 0, true)}) lost money`) : tr('ROI ingênuo contra líquido', 'Naive ROI vs. Net ROI')}
            acao={pior ? <LinkAcento para={`/verbas/acoes/${pior.codigo}`}>{tr('Abrir', 'Open')} {pior.codigo}</LinkAcento> : undefined}
            sub={pior ? `${pior.codigo} · ${pior.tipo_nome} · ${pior.cliente} · ${mesAno(pior.inicio)}: ${pct(pior.roi_ingenuo, 0, true)} → ${pct(pior.roi_liquido, 0, true)} · ${tr('clique no ponto para abrir', 'click a point to open it')}` : undefined} />
          <VerComoTabela tabela={<TabelaSimples contexto="acoes-roi" cabecalho={[tr('Ação', 'Action'), tr('Cliente', 'Customer'), tr('ROI ingênuo', 'Naive ROI'), tr('ROI líquido', 'Net ROI')]}
            linhas={[...filtradas].sort((a, b) => Number(a.roi_liquido) - Number(b.roi_liquido)).slice(0, 30).map((r) => [`${r.codigo} ${r.tipo_nome}`, r.cliente, pct(r.roi_ingenuo, 0, true), pct(r.roi_liquido, 0, true)])} />}>
          <div className="h-[300px]" role="img" aria-label={tr(`Dispersão de ${pontos.length} ações: eixo x ROI ingênuo, eixo y ROI líquido`, `Scatter of ${pontos.length} actions: x axis Naive ROI, y axis Net ROI`)}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 18, left: 0 }}>
                <CartesianGrid stroke="#F0ECE6" />
                <XAxis type="number" dataKey="x" name={tr('Ingênuo', 'Naive ROI')} unit="%" tick={{ fontSize: 12, fill: '#736D66' }} label={{ value: tr('ROI ingênuo →', 'Naive ROI →'), position: 'insideBottomRight', offset: -6, fontSize: 12, fill: '#57524C' }} />
                <YAxis type="number" dataKey="y" name={tr('Líquido', 'Net ROI')} unit="%" tick={{ fontSize: 12, fill: '#736D66' }} width={52} />
                <ZAxis type="number" dataKey="z" range={[20, 220]} />
                <ReferenceLine y={0} stroke="#B0213A" strokeDasharray="4 3" label={{ value: tr('ROI líquido 0', 'Net ROI 0'), position: 'insideTopLeft', fontSize: 11, fill: '#B0213A' }} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => {
                  const p = payload?.[0]?.payload as (typeof pontos)[number] | undefined
                  return p ? <div className="rounded-md bg-superficie p-2 text-[12px] shadow-hover ring-1 ring-linha"><b>{p.codigo}</b> {p.tipo}<br />{p.cliente}<br />{tr('ingênuo', 'naive')} {inteiroBR(p.x)}% · {tr('líquido', 'net')} {inteiroBR(p.y)}%</div> : null
                }} />
                <Scatter data={pontos} fill="#A94A24" isAnimationActive={false} onClick={(p: { codigo?: string }) => p.codigo && navegar(`/verbas/acoes/${p.codigo}`)} cursor="pointer" />
                <Scatter data={destaque} fill="#B0213A" shape="diamond" isAnimationActive={false} onClick={(p: { codigo?: string }) => p.codigo && navegar(`/verbas/acoes/${p.codigo}`)} cursor="pointer" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          </VerComoTabela>
        </Cartao>
        <Cartao rotulo={tr('Quebra por tipo', 'Breakdown by type')}>
          <CabecalhoCartao titulo={tr('Quebra por tipo', 'Breakdown by type')} dica={explicar('Quebra por tipo', 'acoes')} contexto="acoes"
            sub={EN ? `Naive (light) vs. Net (dark); click to filter the ranking${temCs ? '. Commercial Agreements types are judged by cost per incremental liter (Home screen); ROI here is for reference only' : ''}`
              : `Ingênuo (claro) contra líquido (escuro); clique para filtrar o ranking${temCs ? '. Os tipos de Acordos Comerciais são avaliados por custo por litro incremental (tela Início); o ROI aqui é só referência' : ''}`} />
          <VerComoTabela tabela={<TabelaSimples contexto="acoes-tipo" cabecalho={[tr('Tipo', 'Type'), tr('Ingênuo', 'Naive ROI'), tr('Líquido', 'Net ROI'), tr('Ações', 'Actions')]} linhas={porTipo.map((p) => [p.grupo === 'acordos' ? tr(`${p.nome} (avaliado por custo por litro)`, `${p.nome} (judged by cost per liter)`) : p.nome, roiTexto(p.ing), roiTexto(p.liq), p.n])} />}>
          <ul className="flex flex-col gap-3">{porTipo.map((p) => (
            <li key={p.t}><Dica texto={explicar(p.grupo === 'acordos' ? 'Avaliado por custo por litro' : 'Barra por tipo', 'acoes')}><button type="button" onClick={() => setParams(tipo === p.t ? {} : { tipo: p.t }, { replace: true })} className="w-full text-left">
              <span className="flex justify-between text-[13px]"><span><b className={tipo === p.t ? 'text-acento-forte' : ''}>{p.nome}</b>{p.grupo === 'acordos' && <span className="block text-[12px] text-tinta-3">{tr('avaliado por custo por litro', 'judged by cost per liter')}</span>}</span><span className="num text-tinta-2">{roiTexto(p.ing)} → <b className="text-tinta">{roiTexto(p.liq)}</b> · {p.n}</span></span>
              <span className="mt-1 block h-2 rounded-sm bg-acento-suave"><i className="block h-full rounded-sm bg-acento-medio" style={{ width: `${(Math.max(p.ing ?? 0, 0) / maxAbs) * 100}%` }} /></span>
              <span className="mt-0.5 block h-2 rounded-sm"><i className={`block h-full rounded-sm ${(p.liq ?? 0) < 0 ? 'bg-critico' : 'bg-tinta'}`} style={{ width: `${(Math.abs(p.liq ?? 0) / maxAbs) * 100}%` }} /></span>
            </button></Dica></li>
          ))}</ul>
          </VerComoTabela>
        </Cartao>
      </section>

      <Cartao rotulo={tr('Ações que destruíram valor', 'Actions that destroyed value')}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-[18px]"><Termo contexto="acoes" dica={explicar('Ações que destruíram valor, das maiores para as menores', 'acoes')}>{tr('Ações que destruíram valor, das maiores para as menores', 'Actions that destroyed value, largest to smallest')}</Termo></h2>
          {tipo && <Chip ativo aoClicar={() => setParams({}, { replace: true })}>{porTipo.find((p) => p.t === tipo)?.nome}</Chip>}
        </div>
        <TabelaDados dados={destruiram} colunas={colunas} rotulo={tr('Ações que destruíram valor', 'Actions that destroyed value')} arquivo={tr('roi-destruiram-valor', 'roi-value-destroyed')} contexto="acoes-roi" ordemInicial={[{ id: 'perda', desc: true }]}
          aoClicarLinha={(r) => navegar(`/verbas/acoes/${r.codigo}`)} porPagina={8} />
        <div className="mt-4">
          <ComoCalculamos>
            <p>{tr('Unidade: cliente × família × mês, a partir da venda mensal. A ação ocupa meses civis cheios (1 ou 2), sem pró-rata, e só há uma ação de ROI incremental por cliente × família × mês.', 'Unit: customer × product family × month, from monthly sales. An action spans full calendar months (1 or 2), with no pro-rating, and there is only one incremental-ROI action per customer × family × month.')}</p>
            <p>{tr('Baseline (B) = média dos 3 meses mais recentes sem ação, dentro dos 6 meses anteriores, dessazonalizada e reajustada pelo índice sazonal de 2024 para os meses da ação', 'Baseline (B) = average of the 3 most recent months without action, within the previous 6 months, deseasonalized and readjusted by the 2024 seasonal index for the action months')}</p>
            <p>{tr('Incremental bruto (IB) = Real − B · Antecipação de compra, pull-forward (PF) = quedas abaixo do baseline nos 2 meses seguintes · Canibalização (CN) = quedas nas famílias irmãs durante a ação', 'Gross incremental (GI) = Actual − B · Pull-forward (PF) = drops below baseline in the following 2 months · Cannibalization (CN) = drops in sibling product families during the action')}</p>
            <p>{tr('Incremental líquido (IL) = IB − PF − CN, corrigido por diferença-em-diferenças com pelo menos 5 clientes pareados do mesmo segmento e canal', 'Net incremental (NI) = GI − PF − CN, corrected by difference-in-differences with at least 5 matched customers from the same tier and channel')}</p>
            <p>{tr('ROI líquido = (IL × margem por litro − custo) ÷ custo · ROI ingênuo usa IB no lugar de IL', 'Net ROI = (NI × margin per liter − cost) ÷ cost · Naive ROI uses GI instead of NI')}</p>
            <p>{tr('Limitação: ação curta fica diluída no mês, porque a medição é mensal.', 'Limitation: a short action is diluted within its month, because measurement is monthly.')}</p>
            {pior && <p>{EN
              ? `E.g., ${pior.codigo}, GI ${inteiroBR(pior.ib_l)} L, PF ${inteiroBR(pior.pf_l)} L, CN ${inteiroBR(pior.cn_l)} L → NI ${inteiroBR(pior.il_l)} L; cost ${brl(pior.custo)}; closed on ${dataCurta(pior.fechado_em)}`
              : <>Ex.: {pior.codigo}, IB {inteiroBR(pior.ib_l)} L, PF {inteiroBR(pior.pf_l)} L, CN {inteiroBR(pior.cn_l)} L → IL {inteiroBR(pior.il_l)} L; custo {brl(pior.custo)}; fechado em {dataCurta(pior.fechado_em)}</>}</p>}
          </ComoCalculamos>
        </div>
      </Cartao>
    </>
  )
}
