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

/** Campanha já ativa ou apurada: como ela foi aprovada e qual o ID do agreement. */
function AprovacaoEAgreements({ codigo }: { codigo: string }) {
  const p1 = useCampanhaP1(codigo)
  const aprov = useAprovacoesCampanha(codigo)
  if (!p1.data) return null
  return (
    <Cartao rotulo="Aprovação e agreements">
      <CabecalhoCartao titulo="Aprovação e agreements" contexto="campanhas-fluxo" sub={`Criada por ${p1.data.criada_por ?? 'n/d'} · ${p1.data.id_operacoes ? `ID de Operações ${p1.data.id_operacoes}` : 'sem ID de Operações'}`} />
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
    <PainelLateral aberto aoFechar={aoFechar} titulo={l.cliente} sub={`${l.campanha} · ${l.segmento_congelado} congelado · taxa ${pct(l.taxa_efetiva, 1)}`}
      rodape={<LinkAcento para={`/clientes/${l.cliente_codigo}`}>Ver cliente</LinkAcento>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo dica={explicar('Rebate apurado do cliente', CTX)}>Rebate apurado</Termo></span><b className="num block text-[22px]">{brl(l.valor_verba)}</b></div>
        <div className="rounded-md bg-acento-suave p-3"><span className="text-[12px] text-tinta-2"><Termo dica={explicar('Custo por litro do cliente', CTX)}>Custo por litro incremental</Termo></span><b className="num block text-[22px] text-acento-forte">{l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : 'sem incremental'}</b></div>
      </div>
      <p className="text-[15px] leading-relaxed">Investimos <b className="num">{brl(l.valor_verba)}</b> para um cliente que cresceu <b className="num">{base > 0 ? pct(inc / base, 1, true) : 'n/d'}</b> sobre o mesmo trimestre do ano anterior: cada litro novo custou <b className="num">{l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : 'n/d'}</b> (meta até R$ 2,50).</p>
      <ComoCalculamos aberto>
        <p>Mesmo trimestre do ano anterior: {litros(base)} · este trimestre (faturado líquido): {litros(liq)}</p>
        <p>Incremental líquido = {inteiroBR(liq)} − {inteiroBR(base)} = {litros(inc)}</p>
        <p>Custo por litro incremental = {brlCentavos(l.valor_verba)} ÷ {inteiroBR(inc)} = {l.custo_litro_incremental ? brlCentavos(l.custo_litro_incremental) : 'n/d'}</p>
        <p>Deadweight = {inteiroBR(base)} ÷ {inteiroBR(liq)} = {pct(l.deadweight, 1)} do volume pago viria sem a campanha</p>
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
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <Link to={`/clientes/${l.cliente_codigo}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>{l.cliente}</Link> },
    { id: 'seg', header: 'Segmento', accessorKey: 'segmento_congelado', cell: ({ row: { original: l } }) => <SeloSegmento codigo={l.segmento_congelado} /> },
    { id: 'taxa', header: 'Taxa', accessorFn: (l) => Number(l.taxa_efetiva), alinhar: 'direita', cell: ({ getValue }) => pct(getValue() as number, 1) },
    { id: 'real', header: 'Realizado', accessorFn: (l) => Number(l.realizado_litros), alinhar: 'direita', exportar: (l) => l.realizado_litros, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'meta', header: 'Meta', accessorFn: (l) => Number(l.meta_litros), alinhar: 'direita', exportar: (l) => l.meta_litros, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'faltam', header: 'Faltam', accessorFn: (l) => Math.max(0, Number(l.meta_litros) - Number(l.realizado_litros)), alinhar: 'direita', exportar: (l) => Math.max(0, Number(l.meta_litros) - Number(l.realizado_litros)), cell: ({ getValue }) => (Number(getValue()) > 0 ? litros(getValue() as number) : 'na meta') },
    { id: 'proj', header: 'Projeção', accessorFn: (l) => Number(l.projecao_litros) / Number(l.meta_litros), cell: ({ row: { original: l } }) => {
      const p = Number(l.projecao_litros) / Number(l.meta_litros)
      return p >= 1 ? <StatusBadge tom="ok" icone={Check} dica={explicar('Selo bate', CTX)}>bate ({pct(p)})</StatusBadge> : <StatusBadge tom="atencao" icone={X} dica={explicar('Selo não bate', CTX)}>não bate ({pct(p)})</StatusBadge>
    } },
    { id: 'vend', header: 'Vendedor', accessorKey: 'vendedor', exportar: (l) => l.vendedor },
  ], [])

  const colApurada = useMemo<Coluna<CampanhaClienteLinha>[]>(() => [
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <b className="font-semibold">{l.cliente}</b> },
    { id: 'seg', header: 'Segmento', accessorKey: 'segmento_congelado', cell: ({ row: { original: l } }) => <SeloSegmento codigo={l.segmento_congelado} /> },
    { id: 'liq', header: 'Litros líquidos', accessorFn: (l) => Number(l.litros_liquidos ?? 0), alinhar: 'direita', exportar: (l) => l.litros_liquidos ?? 0, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'inc', header: 'Incremental', accessorFn: (l) => Number(l.litros_incrementais ?? 0), alinhar: 'direita', exportar: (l) => l.litros_incrementais ?? 0, cell: ({ getValue }) => litros(getValue() as number) },
    { id: 'verba', header: 'Rebate', accessorFn: (l) => Number(l.valor_verba ?? 0), alinhar: 'direita', exportar: (l) => l.valor_verba ?? 0, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'custo', header: 'Custo/L incremental', accessorFn: (l) => Number(l.custo_litro_incremental ?? 0), alinhar: 'direita', cell: ({ row: { original: l } }) => (l.custo_litro_incremental ? <span className={Number(l.custo_litro_incremental) > META_CUSTO_LITRO ? 'font-semibold text-critico' : ''}>{brlCentavos(l.custo_litro_incremental)}</span> : <span className="text-tinta-3">n/d</span>) },
    { id: 'dw', header: 'Deadweight', accessorFn: (l) => Number(l.deadweight ?? -1), alinhar: 'direita', cell: ({ row: { original: l } }) => (l.deadweight !== null ? pct(l.deadweight, 1) : <span className="text-tinta-3">n/d</span>) },
    { id: 'vend', header: 'Vendedor', accessorKey: 'vendedor', exportar: (l) => l.vendedor },
  ], [])

  if (p1.data && EM_FLUXO.includes(p1.data.status)) {
    return (
      <>
        <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Campanhas', para: '/verbas/campanhas' }, { rotulo: p1.data.nome }]} />
        <CampanhaEmFluxo c={p1.data} />
      </>
    )
  }
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading || p1.isLoading) return <Carregando />
  if (linhas.length === 0) return <EstadoVazio titulo={`Campanha ${codigo} sem clientes no seu escopo.`} />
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
  const tituloTabela = filtro === 'deadweight' ? `${visiveis.length} clientes pagos com deadweight acima de 90%` : filtro === 'fora' ? `${visiveis.length} clientes ainda fora da meta` : filtro === 'perto' ? `${visiveis.length} clientes a menos de 10% da meta` : `${visiveis.length} clientes`
  const sel = linhas.find((l) => l.cliente_codigo === painel)

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Campanhas', para: '/verbas/campanhas' }, { rotulo: c.campanha }]} />
      <CabecalhoPagina titulo={c.campanha} pergunta={ativa ? 'Quantos clientes vão bater a meta e quanto falta para cada um?' : 'Quanto custou cada litro novo e quem recebeu sem crescer?'}
        extra={<p className="mt-1 text-[13px] text-tinta-3">{data(c.inicio)} a {data(c.fim)} · {ativa ? 'em andamento' : 'apurada'}</p>} />
      {ativa ? (
        <GradeKpis>
          <KpiCard rotulo="Clientes na meta" contexto={CTX} valor={`${naMeta} de ${linhas.length}`} comparacao={pct(naMeta / linhas.length)} />
          <KpiCard rotulo="Projeção de fechamento" contexto={CTX} valor={pct(projetam / linhas.length)} comparacao={`${projetam} clientes`} />
          <KpiCard rotulo="Perto da meta (até 10%)" contexto={CTX} valor={String(perto)} comparacao="onde o vendedor mais rende" para={`/verbas/campanhas/${codigo}?filtro=perto`} />
          <KpiCard rotulo="Semanas restantes" contexto={CTX} valor={String(Math.floor(diasEntre(HOJE, c.fim) / 7))} comparacao={`fecha em ${data(c.fim)}`} />
        </GradeKpis>
      ) : (
        <GradeKpis>
          <KpiCard rotulo="Clientes na meta" dica={explicar('Clientes na meta (apurada)', CTX)} valor={`${naMeta} de ${linhas.length}`} comparacao={`${pagos.length} receberam rebate`} />
          <KpiCard rotulo="Rebate apurado" contexto={CTX} valor={brl(verba)} comparacao="apuração publicada; sai em nota de crédito" />
          <KpiCard rotulo="Custo por litro incremental" contexto={CTX} valor={brlCentavos(custoL)} destaque comparacao={`meta até R$ 2,50${media.data ? ` · média jan a out 2026: ${brlCentavos(media.data.cs_custo_litro_incremental)}` : ''}`} />
          <KpiCard rotulo="Deadweight acima de 90%" contexto={CTX} valor={String(dwAlto.length)} para={`/verbas/campanhas/${codigo}?filtro=deadweight`} rodapeTom="atencao" comparacao={`${brl(dwAlto.reduce((s, l) => s + Number(l.valor_verba), 0))} pagos a quem quase não cresceu`} />
        </GradeKpis>
      )}
      {ativa && (
        <Cartao rotulo="Distribuição de atingimento">
          <CabecalhoCartao titulo="Distribuição de atingimento" contexto={CTX} sub="Clientes por faixa de realizado ÷ meta" />
          <VerComoTabela tabela={<TabelaSimples contexto={CTX} cabecalho={['Faixa de atingimento', 'Clientes']} linhas={faixas.map((f) => [f.faixa, f.n])} />}>
          <div className="h-[200px]" role="img" aria-label={faixas.map((f) => `${f.faixa}: ${f.n} clientes`).join('; ')}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={faixas} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <XAxis dataKey="faixa" tick={{ fontSize: 12, fill: '#736D66' }} tickLine={false} axisLine={{ stroke: '#E8E3DC' }} />
                <YAxis tick={{ fontSize: 12, fill: '#736D66' }} tickLine={false} axisLine={false} width={36} />
                <Tooltip formatter={(v: number) => [`${v} clientes`, '']} cursor={{ fill: 'rgba(29,27,25,0.04)' }} />
                <Bar dataKey="n" radius={[3, 3, 0, 0]} isAnimationActive={false}>{faixas.map((f) => <Cell key={f.faixa} fill={f.de >= 1 ? '#1D1B19' : f.de >= 0.8 ? '#A94A24' : '#D69A80'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          </VerComoTabela>
        </Cartao>
      )}
      <Cartao rotulo="Clientes da campanha">
        <div className="mb-4 flex flex-wrap gap-2">
          {ativa ? (<><Chip ativo={filtro === 'fora'} aoClicar={() => alternar('filtro', 'fora')}><Termo contexto={CTX}>Fora da meta</Termo></Chip><Chip ativo={filtro === 'perto'} aoClicar={() => alternar('filtro', 'perto')}><Termo contexto={CTX}>Perto da meta</Termo></Chip></>)
            : (<><Chip ativo={filtro === 'pagos'} aoClicar={() => alternar('filtro', 'pagos')}><Termo contexto={CTX}>Receberam rebate</Termo></Chip><Chip ativo={filtro === 'deadweight'} aoClicar={() => alternar('filtro', 'deadweight')}><Termo dica={explicar('Filtro deadweight', CTX)}>Deadweight acima de 90%</Termo></Chip></>)}
          {segmento && <Chip ativo aoClicar={() => alternar('segmento', null)}><SeloSegmento codigo={segmento} /></Chip>}
        </div>
        <Dica texto={explicar('Lista de clientes', CTX)}><h2 className="mb-3 text-[16px]">{tituloTabela}</h2></Dica>
        <TabelaDados dados={visiveis} colunas={ativa ? colAtiva : colApurada} contexto={CTX} rotulo="Clientes da campanha" arquivo={codigo} placeholderBusca="Buscar cliente"
          ordemInicial={ativa ? [{ id: 'faltam', desc: false }] : [{ id: 'verba', desc: true }]}
          aoClicarLinha={ativa ? undefined : (l) => alternar('painel', l.cliente_codigo)}
          linhaDestacada={ativa ? undefined : (l) => Number(l.custo_litro_incremental ?? 0) > 20} />
      </Cartao>
      <AprovacaoEAgreements codigo={codigo} />
      {sel && !ativa && <PainelApuracao l={sel} aoFechar={() => alternar('painel', null)} />}
    </>
  )
}
