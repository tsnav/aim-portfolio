/** Verbas · Detalhe da campanha (6.8): ativa (quanto falta) ou apurada (custo por litro e deadweight). */
import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Check, X } from 'lucide-react'
import {
  CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Chip, ComoCalculamos, EstadoVazio, Erro, GradeKpis, KpiCard, LinkAcento, SeloSegmento, StatusBadge,
  TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { explicar } from '@/lib/glossario'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useConsulta, usePerformanceGrupos, type CampanhaClienteLinha } from '@/dados/consulta'
import { supabase, exigir } from '@/lib/supabase'
import { brl, brlCentavos, data, inteiroBR, litros, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { Migalhas } from '@/shell/Layout'
import { EM_FLUXO, useAprovacoesCampanha, useCampanhaP1 } from './campanhaDados'
import { AprovacoesParalelas, CampanhaEmFluxo, FichaCampanha, InformarIdCampanha } from './CampanhaFluxo'
import { EN, tr } from '@/lib/idioma'

/** Campanha já ativa ou apurada: como ela foi aprovada e qual o ID do agreement. */
function AprovacaoEAgreements({ codigo }: { codigo: string }) {
  const p1 = useCampanhaP1(codigo)
  const aprov = useAprovacoesCampanha(codigo)
  if (!p1.data) return null
  return (
    <Cartao rotulo={tr('Aprovação e agreements', 'Approval and agreements')}>
      <CabecalhoCartao titulo={tr('Aprovação e agreements', 'Approval and agreements')} dica={explicar('Aprovação e agreements', 'campanhas-fluxo')} contexto="campanhas-fluxo"
        sub={tr(`Criada por ${p1.data.criada_por ?? 'n/d'} · ${p1.data.id_operacoes ? `ID de Operações ${p1.data.id_operacoes}` : 'sem ID de Operações'}`,
          `Created by ${p1.data.criada_por ?? 'n/a'} · ${p1.data.id_operacoes ? `Operations ID ${p1.data.id_operacoes}` : 'no Operations ID'}`)} />
      <FichaCampanha c={p1.data} />
      <div className="mt-5">{aprov.data ? <AprovacoesParalelas itens={aprov.data} /> : <Carregando />}</div>
      <div className="mt-4"><InformarIdCampanha c={p1.data} /></div>
    </Cartao>
  )
}

const META_CUSTO_LITRO = 2.5
const CTX = 'campanhas-detalhe'

function PainelApuracao({ l, aoFechar }: { l: CampanhaClienteLinha; aoFechar: () => void }) {
  const liq = Number(l.litros_liquidos ?? 0)
  const inc = Number(l.litros_incrementais ?? 0)
  const base = liq - inc
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={l.cliente} sub={tr(`${l.campanha} · ${l.segmento_congelado} congelado · taxa ${pct(l.taxa_efetiva, 1)}`, `${l.campanha} · ${l.segmento_congelado} frozen · rate ${pct(l.taxa_efetiva, 1)}`)}
      rodape={<LinkAcento para={`/clientes/${l.cliente_codigo}`}>{tr('Ver cliente', 'View customer')}</LinkAcento>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo dica={explicar('Rebate apurado do cliente', CTX)}>{tr('Rebate apurado', 'Settled rebate')}</Termo></span><b className="num block text-[22px]">{brl(l.valor_verba)}</b></div>
        <div className="rounded-md bg-acento-suave p-3"><span className="text-[12px] text-tinta-2"><Termo dica={explicar('Custo por litro do cliente', CTX)}>{tr('Custo por litro incremental', 'Cost per incremental liter')}</Termo></span><b className="num block text-[22px] text-acento-forte">{l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : tr('sem incremental', 'no incremental')}</b></div>
      </div>
      <p className="text-[15px] leading-relaxed">{EN
        ? <>We invested <b className="num">{brl(l.valor_verba)}</b> in a customer that grew <b className="num">{base > 0 ? pct(inc / base, 1, true) : 'n/a'}</b> over the same quarter last year: each incremental liter cost <b className="num">{l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : 'n/a'}</b> (target up to {brlCentavos(META_CUSTO_LITRO)}).</>
        : <>Investimos <b className="num">{brl(l.valor_verba)}</b> para um cliente que cresceu <b className="num">{base > 0 ? pct(inc / base, 1, true) : 'n/d'}</b> sobre o mesmo trimestre do ano anterior: cada litro novo custou <b className="num">{l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : 'n/d'}</b> (meta até R$ 2,50).</>}</p>
      <ComoCalculamos aberto>
        <p>{EN ? `Same quarter last year: ${litros(base)} · this quarter (net invoiced): ${litros(liq)}` : <>Mesmo trimestre do ano anterior: {litros(base)} · este trimestre (faturado líquido): {litros(liq)}</>}</p>
        <p>{tr('Incremental líquido', 'Net incremental')} = {inteiroBR(liq)} − {inteiroBR(base)} = {litros(inc)}</p>
        <p>{tr('Custo por litro incremental', 'Cost per incremental liter')} = {brlCentavos(l.valor_verba)} ÷ {inteiroBR(inc)} = {l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : tr('n/d', 'n/a')}</p>
        <p>Deadweight = {inteiroBR(base)} ÷ {inteiroBR(liq)} = {pct(l.deadweight, 1)} {tr('do volume pago viria sem a campanha', 'of the paid volume would have come without the campaign')}</p>
      </ComoCalculamos>
    </PainelLateral>
  )
}

export default function CampanhaDetalhe() {
  const { codigo = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const p1 = useCampanhaP1(codigo)
  const media = usePerformanceGrupos()
  const q = useConsulta(['campanha', codigo], async () => exigir<CampanhaClienteLinha[]>(await supabase.from('v_f4_campanha_cliente').select('*').eq('campanha_codigo', codigo)))
  const filtro = params.get('filtro')
  const segmento = params.get('segmento')
  const painel = params.get('painel')
  const linhas = q.data ?? []
  const ativa = linhas[0]?.campanha_status === 'ativa'

  function alternar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (!valor || p.get(chave) === valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const visiveis = useMemo(() => linhas.filter((l) => {
    if (segmento && l.segmento_congelado !== segmento) return false
    if (filtro === 'fora') return Number(l.realizado_litros) < Number(l.meta_litros)
    if (filtro === 'perto') return Number(l.realizado_litros) < Number(l.meta_litros) && Number(l.realizado_litros) >= 0.9 * Number(l.meta_litros)
    if (filtro === 'deadweight') return Number(l.deadweight ?? 0) > 0.9
    if (filtro === 'pagos') return Number(l.valor_verba ?? 0) > 0
    return true
  }), [linhas, filtro, segmento])

  const colAtiva = useMemo<Coluna<CampanhaClienteLinha>[]>(() => [
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', CTX), accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <Link to={`/clientes/${l.cliente_codigo}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>{l.cliente}</Link> },
    { id: 'seg', header: tr('Segmento', 'Tier'), dica: explicar('Segmento', CTX), accessorKey: 'segmento_congelado', cell: ({ row: { original: l } }) => <SeloSegmento codigo={l.segmento_congelado} /> },
    { id: 'taxa', header: tr('Taxa', 'Rate'), dica: explicar('Taxa', CTX), accessorFn: (l) => Number(l.taxa_efetiva), alinhar: 'direita', cell: ({ getValue }) => pct(getValue() as number, 1) },
    { id: 'real', header: tr('Realizado', 'Actual'), dica: explicar('Realizado', CTX), accessorFn: (l) => Number(l.realizado_litros), alinhar: 'direita', exportar: (l) => l.realizado_litros, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'meta', header: tr('Meta', 'Target'), dica: explicar('Meta', CTX), accessorFn: (l) => Number(l.meta_litros), alinhar: 'direita', exportar: (l) => l.meta_litros, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'faltam', header: tr('Faltam', 'To go'), dica: explicar('Faltam', CTX), accessorFn: (l) => Math.max(0, Number(l.meta_litros) - Number(l.realizado_litros)), alinhar: 'direita', exportar: (l) => Math.max(0, Number(l.meta_litros) - Number(l.realizado_litros)), cell: ({ getValue }) => (Number(getValue()) > 0 ? litros(getValue() as number) : tr('na meta', 'on target')) },
    { id: 'proj', header: tr('Projeção', 'Projection'), dica: explicar('Projeção', CTX), accessorFn: (l) => Number(l.projecao_litros) / Number(l.meta_litros), cell: ({ row: { original: l } }) => {
      const p = Number(l.projecao_litros) / Number(l.meta_litros)
      return p >= 1 ? <StatusBadge tom="ok" icone={Check} dica={explicar('Selo bate', CTX)}>{tr('bate', 'hits')} ({pct(p)})</StatusBadge> : <StatusBadge tom="atencao" icone={X} dica={explicar('Selo não bate', CTX)}>{tr('não bate', 'misses')} ({pct(p)})</StatusBadge>
    } },
    { id: 'vend', header: tr('Vendedor', 'Sales rep'), dica: explicar('Vendedor', CTX), accessorKey: 'vendedor', exportar: (l) => l.vendedor },
  ], [])

  const colApurada = useMemo<Coluna<CampanhaClienteLinha>[]>(() => [
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', CTX), accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <b className="font-semibold">{l.cliente}</b> },
    { id: 'seg', header: tr('Segmento', 'Tier'), dica: explicar('Segmento', CTX), accessorKey: 'segmento_congelado', cell: ({ row: { original: l } }) => <SeloSegmento codigo={l.segmento_congelado} /> },
    { id: 'liq', header: tr('Litros líquidos', 'Net liters'), dica: explicar('Litros líquidos', CTX), accessorFn: (l) => Number(l.litros_liquidos ?? 0), alinhar: 'direita', exportar: (l) => l.litros_liquidos ?? 0, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'inc', header: tr('Incremental', 'Incremental'), dica: explicar('Incremental', CTX), accessorFn: (l) => Number(l.litros_incrementais ?? 0), alinhar: 'direita', exportar: (l) => l.litros_incrementais ?? 0, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'verba', header: tr('Rebate', 'Rebate'), dica: explicar('Rebate', CTX), accessorFn: (l) => Number(l.valor_verba ?? 0), alinhar: 'direita', exportar: (l) => l.valor_verba ?? 0, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'custo', header: tr('Custo/L incremental', 'Cost per incremental liter'), dica: explicar('Custo/L incremental', CTX), accessorFn: (l) => Number(l.custo_litro_incremental ?? 0), alinhar: 'direita', cell: ({ row: { original: l } }) => (l.custo_litro_incremental ? <span className={Number(l.custo_litro_incremental) > META_CUSTO_LITRO ? 'font-semibold text-critico' : ''}>{brlCentavos(l.custo_litro_incremental)}</span> : <span className="text-tinta-3">{tr('n/d', 'n/a')}</span>) },
    { id: 'dw', header: tr('Deadweight', 'Deadweight'), dica: explicar('Deadweight', CTX), accessorFn: (l) => Number(l.deadweight ?? -1), alinhar: 'direita', cell: ({ row: { original: l } }) => (l.deadweight !== null ? pct(l.deadweight, 1) : <span className="text-tinta-3">{tr('n/d', 'n/a')}</span>) },
    { id: 'vend', header: tr('Vendedor', 'Sales rep'), dica: explicar('Vendedor', CTX), accessorKey: 'vendedor', exportar: (l) => l.vendedor },
  ], [])

  if (p1.data && EM_FLUXO.includes(p1.data.status)) {
    return (
      <>
        <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Campanhas', 'Campaigns'), para: '/verbas/campanhas' }, { rotulo: p1.data.nome }]} />
        <CampanhaEmFluxo c={p1.data} />
      </>
    )
  }
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading || p1.isLoading) return <Carregando />
  if (linhas.length === 0) return <EstadoVazio titulo={tr(`Campanha ${codigo} sem clientes no seu escopo.`, `Campaign ${codigo} has no customers in your scope.`)} />
  const c = linhas[0]
  const naMeta = linhas.filter((l) => (ativa ? Number(l.realizado_litros) >= Number(l.meta_litros) : l.atingiu)).length
  const projetam = linhas.filter((l) => Number(l.projecao_litros) >= Number(l.meta_litros)).length
  const perto = linhas.filter((l) => Number(l.realizado_litros) < Number(l.meta_litros) && Number(l.realizado_litros) >= 0.9 * Number(l.meta_litros)).length
  const pagos = linhas.filter((l) => Number(l.valor_verba ?? 0) > 0)
  const verba = pagos.reduce((s, l) => s + Number(l.valor_verba), 0)
  const publicadas = linhas.filter((l) => l.apuracao_status === 'publicada')
  const custoL = publicadas.reduce((s, l) => s + Number(l.valor_verba ?? 0), 0) / (publicadas.reduce((s, l) => s + Number(l.litros_incrementais ?? 0), 0) || 1)
  const dwAlto = linhas.filter((l) => Number(l.deadweight ?? 0) > 0.9)
  const faixas = Array.from({ length: 8 }, (_, i) => ({ faixa: i === 7 ? '140%+' : `${i * 20}%`, de: i * 0.2, ate: i === 7 ? 99 : (i + 1) * 0.2 }))
    .map((f) => ({ ...f, n: linhas.filter((l) => { const a = Number(l.realizado_litros) / Number(l.meta_litros); return a >= f.de && a < f.ate }).length }))
  const nv = visiveis.length
  const clientesEn = `${nv} ${nv === 1 ? 'customer' : 'customers'}`
  const tituloTabela = filtro === 'deadweight' ? tr(`${nv} clientes pagos com deadweight acima de 90%`, `${clientesEn} paid with deadweight above 90%`)
    : filtro === 'fora' ? tr(`${nv} clientes ainda fora da meta`, `${clientesEn} still below target`)
      : filtro === 'perto' ? tr(`${nv} clientes a menos de 10% da meta`, `${clientesEn} within 10% of target`) : tr(`${nv} clientes`, clientesEn)
  const sel = linhas.find((l) => l.cliente_codigo === painel)

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Campanhas', 'Campaigns'), para: '/verbas/campanhas' }, { rotulo: c.campanha }]} />
      <CabecalhoPagina titulo={c.campanha} pergunta={ativa ? tr('Quantos clientes vão bater a meta e quanto falta para cada um?', 'How many customers will hit the target, and how far is each one?') : tr('Quanto custou cada litro novo e quem recebeu sem crescer?', 'What did each incremental liter cost, and who got paid without growing?')}
        extra={<p className="mt-1 text-[13px] text-tinta-3">{data(c.inicio)} {tr('a', 'to')} {data(c.fim)} · {ativa ? tr('em andamento', 'in progress') : tr('apurada', 'settled')}</p>} />
      {ativa ? (
        <GradeKpis>
          <KpiCard rotulo={tr('Clientes na meta', 'Customers on target')} contexto={CTX} dica={explicar('Clientes na meta', CTX)} valor={tr(`${naMeta} de ${linhas.length}`, `${naMeta} of ${linhas.length}`)} comparacao={pct(naMeta / linhas.length)} />
          <KpiCard rotulo={tr('Projeção de fechamento', 'Closing projection')} contexto={CTX} dica={explicar('Projeção de fechamento', CTX)} valor={pct(projetam / linhas.length)} comparacao={tr(`${projetam} clientes`, `${projetam} ${projetam === 1 ? 'customer' : 'customers'}`)} />
          <KpiCard rotulo={tr('Perto da meta (até 10%)', 'Close to target (within 10%)')} contexto={CTX} dica={explicar('Perto da meta (até 10%)', CTX)} valor={String(perto)} comparacao={tr('onde o vendedor mais rende', 'where the sales rep has the most impact')} para={`/verbas/campanhas/${codigo}?filtro=perto`} />
          <KpiCard rotulo={tr('Semanas restantes', 'Weeks left')} contexto={CTX} dica={explicar('Semanas restantes', CTX)} valor={String(Math.floor(diasEntre(HOJE, c.fim) / 7))} comparacao={tr(`fecha em ${data(c.fim)}`, `closes ${data(c.fim)}`)} />
        </GradeKpis>
      ) : (
        <GradeKpis>
          <KpiCard rotulo={tr('Clientes na meta', 'Customers on target')} dica={explicar('Clientes na meta (apurada)', CTX)} valor={tr(`${naMeta} de ${linhas.length}`, `${naMeta} of ${linhas.length}`)} comparacao={tr(`${pagos.length} receberam rebate`, `${pagos.length} received a rebate`)} />
          <KpiCard rotulo={tr('Rebate apurado', 'Settled rebate')} contexto={CTX} dica={explicar('Rebate apurado', CTX)} valor={brl(verba)} comparacao={tr('apuração publicada; sai em nota de crédito', 'settlement published; paid as a credit note')} />
          <KpiCard rotulo={tr('Custo por litro incremental', 'Cost per incremental liter')} contexto={CTX} dica={explicar('Custo por litro incremental', CTX)} valor={brlCentavos(custoL)} destaque comparacao={tr(`meta até R$ 2,50${media.data ? ` · média jan a out 2026: ${brlCentavos(media.data.cs_custo_litro_incremental)}` : ''}`,
            `target up to ${brlCentavos(META_CUSTO_LITRO)}${media.data ? ` · Jan to Oct 2026 average: ${brlCentavos(media.data.cs_custo_litro_incremental)}` : ''}`)} />
          <KpiCard rotulo={tr('Deadweight acima de 90%', 'Deadweight above 90%')} contexto={CTX} dica={explicar('Deadweight acima de 90%', CTX)} valor={String(dwAlto.length)} para={`/verbas/campanhas/${codigo}?filtro=deadweight`} rodapeTom="atencao" comparacao={tr(`${brl(dwAlto.reduce((s, l) => s + Number(l.valor_verba), 0))} pagos a quem quase não cresceu`, `${brl(dwAlto.reduce((s, l) => s + Number(l.valor_verba), 0))} paid to customers that barely grew`)} />
        </GradeKpis>
      )}
      {ativa && (
        <Cartao rotulo={tr('Distribuição de atingimento', 'Target attainment distribution')}>
          <CabecalhoCartao titulo={tr('Distribuição de atingimento', 'Target attainment distribution')} dica={explicar('Distribuição de atingimento', CTX)} contexto={CTX} sub={tr('Clientes por faixa de realizado ÷ meta', 'Customers by actual ÷ target range')} />
          <VerComoTabela tabela={<TabelaSimples contexto={CTX} cabecalho={[tr('Faixa de atingimento', 'Attainment range'), tr('Clientes', 'Customers')]} linhas={faixas.map((f) => [f.faixa, f.n])} />}>
          <div className="h-[200px]" role="img" aria-label={faixas.map((f) => tr(`${f.faixa}: ${f.n} clientes`, `${f.faixa}: ${f.n} ${f.n === 1 ? 'customer' : 'customers'}`)).join('; ')}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={faixas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <XAxis dataKey="faixa" tick={{ fontSize: 12, fill: '#736D66' }} tickLine={false} axisLine={{ stroke: '#E8E3DC' }} />
                <YAxis tick={{ fontSize: 12, fill: '#736D66' }} tickLine={false} axisLine={false} width={36} />
                <Tooltip formatter={(v: number) => [tr(`${v} clientes`, `${v} ${v === 1 ? 'customer' : 'customers'}`), '']} cursor={{ fill: 'rgba(29,27,25,0.04)' }} />
                <Bar dataKey="n" radius={[3, 3, 0, 0]} isAnimationActive={false}>{faixas.map((f) => <Cell key={f.faixa} fill={f.de >= 1 ? '#1D1B19' : f.de >= 0.8 ? '#A94A24' : '#D69A80'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          </VerComoTabela>
        </Cartao>
      )}
      <Cartao rotulo={tr('Clientes da campanha', 'Campaign customers')}>
        <div className="mb-4 flex flex-wrap gap-2">
          {ativa ? (<><Chip ativo={filtro === 'fora'} aoClicar={() => alternar('filtro', 'fora')}><Termo contexto={CTX} dica={explicar('Fora da meta', CTX)}>{tr('Fora da meta', 'Below target')}</Termo></Chip><Chip ativo={filtro === 'perto'} aoClicar={() => alternar('filtro', 'perto')}><Termo contexto={CTX} dica={explicar('Perto da meta', CTX)}>{tr('Perto da meta', 'Close to target')}</Termo></Chip></>)
            : (<><Chip ativo={filtro === 'pagos'} aoClicar={() => alternar('filtro', 'pagos')}><Termo contexto={CTX} dica={explicar('Receberam rebate', CTX)}>{tr('Receberam rebate', 'Received rebate')}</Termo></Chip><Chip ativo={filtro === 'deadweight'} aoClicar={() => alternar('filtro', 'deadweight')}><Termo dica={explicar('Filtro deadweight', CTX)}>{tr('Deadweight acima de 90%', 'Deadweight above 90%')}</Termo></Chip></>)}
          {segmento && <Chip ativo aoClicar={() => alternar('segmento', null)}><SeloSegmento codigo={segmento} /></Chip>}
        </div>
        <Dica texto={explicar('Lista de clientes', CTX)}><h2 className="mb-3 text-[16px]">{tituloTabela}</h2></Dica>
        <TabelaDados dados={visiveis} colunas={ativa ? colAtiva : colApurada} contexto={CTX} rotulo={tr('Clientes da campanha', 'Campaign customers')} arquivo={codigo} placeholderBusca={tr('Buscar cliente', 'Search customer')}
          ordemInicial={ativa ? [{ id: 'faltam', desc: false }] : [{ id: 'verba', desc: true }]}
          aoClicarLinha={ativa ? undefined : (l) => alternar('painel', l.cliente_codigo)}
          linhaDestacada={ativa ? undefined : (l) => Number(l.custo_litro_incremental ?? 0) > 20} />
      </Cartao>
      <AprovacaoEAgreements codigo={codigo} />
      {sel && !ativa && <PainelApuracao l={sel} aoFechar={() => alternar('painel', null)} />}
    </>
  )
}
