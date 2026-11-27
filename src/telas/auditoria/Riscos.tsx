/** Auditoria · Riscos: "Onde está o dinheiro em risco e o que vence primeiro?". */
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Abas, BadgePrazo, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, ComoCalculamos, EstadoVazio, Erro, GradeKpis, KpiCard,
  LinkAcento, Nota, TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import {
  CORTE_ALTO, CORTE_MEDIO, DESDE_AUDITORIA, DIAS_PRAZO_CURTO, FAIXA, ROTULO_TIPO, TIPOS, aguardaDiretoria, faixaDoScore, useAnomalias, useRetidoPorAcao,
  useScoreVendedores, type AnomaliaLinha, type Faixa, type ScoreVendedor, type TipoAnomalia,
} from '@/dados/auditoria'
import { brl, brlCheio, data, inteiroBR, plural } from '@/lib/formato'
import { HOJE, PERIODO_ROTULO, prazoSla } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { BarraFiltros, FiltroSelect, useFiltrosUrl } from '@/componentes/politicaComum'
import { SeloScore, SeloSituacao } from './comum'

const COR_FAIXA: Record<Faixa, string> = { alto: '#B0213A', medio: '#C58A2B', baixo: '#B9B1A8' }
const COR = { tinta3: '#736D66', linha: '#E8E3DC', grade: '#F0ECE6' }
const BALDES = [
  { rotulo: '0 a 29', de: 0, ate: 29 }, { rotulo: '30 a 59', de: 30, ate: 59 }, { rotulo: '60 a 69', de: 60, ate: 69 },
  { rotulo: '70 a 79', de: 70, ate: 79 }, { rotulo: '80 a 89', de: 80, ate: 89 }, { rotulo: '90 a 100', de: 90, ate: 100 },
]
const SITUACOES = [
  { valor: 'diretoria', rotulo: 'Aguardando Diretoria' }, { valor: 'decididos', rotulo: 'Decididos' }, { valor: 'todos', rotulo: 'Todos' },
]
const PRAZOS = [{ valor: '7d', rotulo: `Vence em até ${DIAS_PRAZO_CURTO} dias` }, { valor: 'sem', rotulo: 'Sem prazo' }]
const RANKINGS = [{ chave: 'itens', rotulo: 'Itens' }, { chave: 'clientes', rotulo: 'Clientes' }, { chave: 'vendedores', rotulo: 'Vendedores' }] as const

function venceLogo(a: AnomaliaLinha): boolean {
  return a.aberto && a.dias_para_prazo !== null && a.dias_para_prazo >= 0 && a.dias_para_prazo <= DIAS_PRAZO_CURTO
}
const soma = (xs: AnomaliaLinha[], f: (a: AnomaliaLinha) => number) => xs.reduce((s, a) => s + Number(f(a)), 0)

interface LinhaCliente { cliente_id: number; codigo: string; cliente: string; regiao: string; casos: number; score: number; valor: number; tipo: TipoAnomalia }

/** Score do cliente: maior score entre os itens abertos, desempate pelo valor em risco. */
function porCliente(itens: AnomaliaLinha[]): LinhaCliente[] {
  const mapa = new Map<number, LinhaCliente>()
  itens.forEach((a) => {
    const atual = mapa.get(a.cliente_id)
    if (!atual) {
      mapa.set(a.cliente_id, { cliente_id: a.cliente_id, codigo: a.cliente_codigo, cliente: a.cliente, regiao: a.regiao, casos: 1, score: a.score, valor: Number(a.valor_em_risco), tipo: a.tipo })
      return
    }
    mapa.set(a.cliente_id, { ...atual, casos: atual.casos + 1, valor: atual.valor + Number(a.valor_em_risco),
      score: Math.max(atual.score, a.score), tipo: a.score > atual.score ? a.tipo : atual.tipo })
  })
  return [...mapa.values()].sort((x, y) => y.score - x.score || y.valor - x.valor)
}

function Filas({ todos, fila, aoMudar }: { todos: AnomaliaLinha[]; fila: string | null; aoMudar: (t: string | null) => void }) {
  const resumo = TIPOS.map((t) => {
    const itens = todos.filter((a) => a.tipo === t.tipo && (t.tipo === 'evidencia_invalida' ? !a.aberto && a.status !== 'descartada' : a.aberto))
    const valor = t.tipo === 'evidencia_invalida' ? soma(itens, (a) => Number(a.valor_evitado) + Number(a.valor_recuperado)) : soma(itens, (a) => a.valor_em_risco)
    const maior = [...itens].sort((x, y) => y.score - x.score || y.valor_em_risco - x.valor_em_risco)[0]
    return { ...t, itens, valor, maior }
  })
  const sel = resumo.find((r) => r.tipo === fila) ?? resumo[0]
  const confirmados = sel.tipo === 'evidencia_invalida'
  return (
    <Cartao rotulo="Filas por tipo">
      <CabecalhoCartao titulo="Filas por tipo de risco" contexto="auditoria" sub="Casos abertos por regra; evidência inválida mostra os casos já confirmados" />
      <Abas rotulo="Filas por tipo" itens={resumo.map((r) => ({ rotulo: r.rotulo, contador: r.itens.length, ativo: r.tipo === sel.tipo, aoClicar: () => aoMudar(r.tipo) }))} />
      <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
        <div>
          <Dica texto={explicar(confirmados ? 'Fila confirmados' : 'Fila em risco', 'auditoria')}><h3 className="text-[16px]">
            {sel.itens.length === 0 ? `Nenhum caso aberto de ${sel.rotulo.toLowerCase()}`
              : confirmados ? `${plural(sel.itens.length, 'caso confirmado evitou', 'casos confirmados evitaram')} ${brlCheio(sel.valor)}`
                : `${plural(sel.itens.length, 'caso soma', 'casos somam')} ${brlCheio(sel.valor)} em risco`}
          </h3></Dica>
          <p className="mt-1 text-[14px] text-tinta-2"><Termo dica={explicar('Regra da fila', 'auditoria')}>Regra:</Termo> {sel.regra}</p>
          {sel.maior && (
            <p className="mt-3 text-[14px]"><Termo contexto="auditoria">Maior caso</Termo>: <LinkAcento para={`/auditoria/anomalias/${sel.maior.codigo}`}>{sel.maior.codigo} · {sel.maior.cliente}</LinkAcento>{' '}
              <span className="num text-tinta-2">({brlCheio(sel.maior.valor_em_risco)}, score {sel.maior.score})</span></p>
          )}
        </div>
        <div className="flex items-start">
          <button type="button" className="link-acento" onClick={() => aoMudar(sel.tipo)}>Ver os itens desta fila no ranking</button>
        </div>
      </div>
    </Cartao>
  )
}

function Histograma({ itens }: { itens: AnomaliaLinha[] }) {
  const dados = BALDES.map((b) => {
    const n = itens.filter((a) => a.score >= b.de && a.score <= b.ate).length
    return { ...b, n, faixa: faixaDoScore(b.de) }
  })
  const altos = itens.filter((a) => a.score >= 80).length
  const titulo = itens.length === 0 ? 'Nenhum caso com estes filtros'
    : `${altos} de ${plural(itens.length, 'caso', 'casos')} ${altos === 1 ? 'tem' : 'têm'} score 80 ou mais`
  return (
    <Cartao rotulo="Distribuição do score">
      <CabecalhoCartao titulo={titulo} dica={explicar('Distribuição do score', 'auditoria')} sub="Quantidade de casos por faixa de score, com os filtros acima" />
      <VerComoTabela tabela={<TabelaSimples contexto="auditoria-histograma" cabecalho={['Score', 'Faixa', 'Casos']} linhas={dados.map((d) => [d.rotulo, FAIXA[d.faixa].rotulo, d.n])} />}>
        <div className="h-[220px]" role="img" aria-label={`Histograma de score: ${dados.map((d) => `${d.rotulo}: ${d.n}`).join('; ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={COR.grade} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fontSize: 12, fill: COR.tinta3 }} tickLine={false} axisLine={{ stroke: COR.linha }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: COR.tinta3 }} tickLine={false} axisLine={false} width={32} />
              <Tooltip cursor={{ fill: 'rgba(29,27,25,0.04)' }} formatter={(v: number) => [v, 'Casos']} />
              <Bar dataKey="n" name="Casos" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {dados.map((d) => <Cell key={d.rotulo} fill={COR_FAIXA[d.faixa]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </VerComoTabela>
      <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-tinta-2">
        {(['alto', 'medio', 'baixo'] as Faixa[]).map((f) => (
          <Dica key={f} texto={explicar(`Faixa ${FAIXA[f].rotulo}`, 'auditoria')}><span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: COR_FAIXA[f] }} />{FAIXA[f].rotulo}: {FAIXA[f].texto}</span></Dica>
        ))}
      </div>
    </Cartao>
  )
}

export default function Riscos() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const q = useAnomalias()
  const vend = useScoreVendedores()
  const retidoQ = useRetidoPorAcao()
  const retidoPor = useMemo(() => retidoQ.data ?? {}, [retidoQ.data])
  const { params, mudar, definir, limpar } = useFiltrosUrl()
  const f = {
    fila: params.get('fila'), tipo: params.get('tipo'), faixa: params.get('faixa'), regiao: params.get('regiao'),
    vendedor: params.get('vendedor'), situacao: params.get('situacao'), prazo: params.get('prazo'),
  }
  const ranking = params.get('ranking') ?? 'itens'

  const colItens = useMemo<Coluna<AnomaliaLinha>[]>(() => [
    { id: 'codigo', header: 'Caso', accessorKey: 'codigo', exportar: (a) => a.codigo,
      cell: ({ row: { original: a } }) => <span><LinkAcento para={`/auditoria/anomalias/${a.codigo}`}>{a.codigo}</LinkAcento><span className="block text-[12px] text-tinta-3">{ROTULO_TIPO[a.tipo]}</span></span> },
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (a) => a.cliente,
      cell: ({ row: { original: a } }) => <span>{a.cliente}<span className="block text-[12px] text-tinta-3">{a.vendedor ?? 'n/d'} · {a.regiao}</span></span> },
    { id: 'score', header: 'Score', accessorKey: 'score', exportar: (a) => a.score, cell: ({ row: { original: a } }) => <SeloScore score={a.score} /> },
    { id: 'valor', header: 'Valor em risco', accessorFn: (a) => Number(a.valor_em_risco), alinhar: 'direita', exportar: (a) => a.valor_em_risco, cell: ({ getValue }) => brlCheio(getValue() as number) },
    { id: 'retido', header: 'Retido', accessorFn: (a) => (a.aberto && a.acao_codigo ? retidoPor[a.acao_codigo] ?? 0 : 0), alinhar: 'direita',
      exportar: (a) => (a.aberto && a.acao_codigo ? retidoPor[a.acao_codigo] ?? 0 : 0),
      cell: ({ getValue, row: { original: a } }) => ((getValue() as number) > 0 ? <span className="whitespace-nowrap font-semibold">{brlCheio(getValue() as number)}</span>
        : a.aberto && a.em_extracao ? <span className="text-[12px] text-tinta-2"><Termo contexto="auditoria">em extração</Termo></span> : <span className="text-tinta-3">não</span>) },
    { id: 'prazo', header: 'Prazo', accessorFn: (a) => a.prazo ?? '9999', exportar: (a) => a.prazo ?? '',
      cell: ({ row: { original: a } }) => (a.aberto && a.prazo ? <BadgePrazo {...prazoSla(a.prazo)} /> : <span className="text-tinta-3">{a.prazo ? data(a.prazo) : 'sem prazo'}</span>) },
    { id: 'situacao', header: 'Situação', accessorKey: 'status', exportar: (a) => a.status, cell: ({ row: { original: a } }) => <SeloSituacao a={a} /> },
  ], [retidoPor])

  const colClientes = useMemo<Coluna<LinhaCliente>[]>(() => [
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (c) => c.cliente,
      cell: ({ row: { original: c } }) => <span><LinkAcento para={`/clientes/${c.codigo}`}>{c.cliente}</LinkAcento><span className="block text-[12px] text-tinta-3">{c.regiao}</span></span> },
    { id: 'score', header: 'Score do cliente', accessorKey: 'score', exportar: (c) => c.score, cell: ({ row: { original: c } }) => <SeloScore score={c.score} /> },
    { id: 'tipo', header: 'Maior risco', accessorFn: (c) => ROTULO_TIPO[c.tipo], exportar: (c) => ROTULO_TIPO[c.tipo] },
    { id: 'casos', header: 'Casos', accessorKey: 'casos', alinhar: 'direita', exportar: (c) => c.casos },
    { id: 'valor', header: 'Valor em risco', accessorKey: 'valor', alinhar: 'direita', exportar: (c) => c.valor, cell: ({ getValue }) => brlCheio(getValue() as number) },
  ], [])

  const colVendedores = useMemo<Coluna<ScoreVendedor>[]>(() => [
    { id: 'vendedor', header: 'Vendedor', accessorKey: 'vendedor', exportar: (v) => v.vendedor,
      cell: ({ row: { original: v } }) => <span>{v.vendedor}<span className="block text-[12px] text-tinta-3">{v.regiao}</span></span> },
    { id: 'score', header: 'Score', accessorKey: 'score', exportar: (v) => v.score, cell: ({ row: { original: v } }) => <SeloScore score={v.score} /> },
    { id: 'v1', header: 'Recusas por evidência inválida', accessorKey: 'recusas', alinhar: 'direita', exportar: (v) => v.recusas,
      cell: ({ row: { original: v } }) => <span>{v.recusas} <span className="text-tinta-3">(+{v.v1})</span></span> },
    { id: 'v2', header: 'Casos da conta', accessorKey: 'casos', alinhar: 'direita', exportar: (v) => v.casos,
      cell: ({ row: { original: v } }) => <span>{v.casos} <span className="text-tinta-3">(+{v.v2})</span></span> },
    { id: 'v3', header: 'Margem incremental x verba', accessorFn: (v) => Number(v.margem_incremental) - Number(v.verba), alinhar: 'direita',
      exportar: (v) => Number(v.margem_incremental) - Number(v.verba),
      cell: ({ row: { original: v } }) => <span>{brl(v.margem_incremental)} de {brl(v.verba)} <span className="text-tinta-3">(+{v.v3})</span></span> },
  ], [])

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (!q.data) return <Carregando />
  const todos = q.data
  const abertos = todos.filter((a) => a.aberto)
  const emRisco = soma(abertos, (a) => a.valor_em_risco)
  const logo = abertos.filter(venceLogo)
  const decididos = todos.filter((a) => !a.aberto && a.decidida_em && a.decidida_em >= DESDE_AUDITORIA)
  const evitado = soma(decididos, (a) => Number(a.valor_evitado) + Number(a.valor_recuperado))
  const comEvitado = decididos.filter((a) => Number(a.valor_evitado) + Number(a.valor_recuperado) > 0)
  const maior = [...abertos].sort((x, y) => y.valor_em_risco - x.valor_em_risco)[0]
  const naDiretoria = abertos.filter(aguardaDiretoria).length
  const comRetido = abertos.filter((a) => a.acao_codigo && (retidoPor[a.acao_codigo] ?? 0) > 0)
  const retido = soma(comRetido, (a) => retidoPor[a.acao_codigo as string] ?? 0)

  const regioes = [...new Set(todos.map((a) => a.regiao))].sort()
  const vendedores = [...new Set(todos.map((a) => a.vendedor).filter((v): v is string => Boolean(v)))].sort()
  const filtrados = todos.filter((a) => {
    const sit = f.situacao === 'todos' ? true : f.situacao === 'decididos' ? !a.aberto : f.situacao === 'diretoria' ? aguardaDiretoria(a) : a.aberto
    return sit && (!f.tipo || a.tipo === f.tipo) && (!f.faixa || a.faixa === f.faixa) && (!f.regiao || a.regiao === f.regiao)
      && (!f.vendedor || a.vendedor === f.vendedor)
      && (!f.prazo || (f.prazo === '7d' ? venceLogo(a) : a.prazo === null))
  })
  const clientes = porCliente(filtrados.filter((a) => a.aberto))
  const scoreVend = (vend.data ?? []).filter((v) => (!f.regiao || v.regiao === f.regiao) && (!f.vendedor || v.vendedor === f.vendedor))
    .sort((x, y) => y.score - x.score || x.vendedor.localeCompare(y.vendedor))
  const filtroAtivo = Object.entries(f).some(([k, v]) => k !== 'fila' && Boolean(v))
  const decide = perfil.papel === 'controller'
  const sub = perfil.papel === 'gerente' ? `Sua região${perfil.regiaoNome ? `: ${perfil.regiaoNome}` : ''}` : 'Todas as regiões'

  const tituloItens = `${plural(filtrados.length, 'item', 'itens')} por score · ${brlCheio(soma(filtrados, (a) => a.valor_em_risco))} em risco`

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Auditoria', para: '/auditoria/riscos' }, { rotulo: 'Riscos' }]} />
      <CabecalhoPagina titulo={<Termo contexto="auditoria">Riscos e anomalias</Termo>} pergunta="Onde está o dinheiro em risco e o que vence primeiro?"
        extra={<p className="mt-2 text-[14px] text-tinta-2">{sub} · {decide ? 'Você decide os casos como Controller.' : 'Os casos são decididos pelo Controller.'}</p>}
        acoes={<LinkAcento para="/auditoria/trilha">Trilha de auditoria</LinkAcento>} />

      <GradeKpis>
        <KpiCard rotulo="Casos abertos" contexto="auditoria" valor={inteiroBR(abertos.length)} para="/auditoria/riscos?ranking=itens"
          comparacao={naDiretoria > 0 ? `${naDiretoria} aguardando a Diretoria` : `${abertos.filter((a) => a.status === 'em_analise').length} em análise`} />
        <KpiCard rotulo="Valor em risco" contexto="auditoria" valor={brl(emRisco)}
          comparacao={comRetido.length > 0 ? <Dica texto={explicar('Retido até a decisão', 'auditoria')}><span>{`${brl(retido)} retidos em ${plural(comRetido.length, 'caso', 'casos')} até a decisão`}</span></Dica> : maior ? `Maior: ${maior.cliente}, ${brl(maior.valor_em_risco)}` : 'Nenhum caso aberto'} />
        <KpiCard rotulo={`Vence em ${DIAS_PRAZO_CURTO} dias`} contexto="auditoria" valor={inteiroBR(logo.length)} para={`/auditoria/riscos?prazo=7d&ranking=itens`}
          rodapeTom={logo.length ? 'critico' : undefined} comparacao={logo.length ? `${brl(soma(logo, (a) => a.valor_em_risco))} com prazo até ${data(logo.map((a) => a.prazo as string).sort().pop() ?? HOJE)}` : 'Nada vence esta semana'} />
        <KpiCard rotulo="Evitado desde jan/2025" contexto="auditoria" valor={brl(evitado)} comparacao={`${plural(comEvitado.length, 'caso confirmado', 'casos confirmados')}`} />
      </GradeKpis>

      <Filas todos={todos} fila={f.fila} aoMudar={(t) => definir({ fila: t, tipo: t, situacao: t === 'evidencia_invalida' ? 'decididos' : null, ranking: 'itens' })} />

      <Cartao rotulo="Rankings">
        <CabecalhoCartao titulo="Rankings de risco" contexto="auditoria" sub="Itens, clientes e vendedores ordenados pelo score; os filtros valem para as três abas" />
        <BarraFiltros ativo={filtroAtivo} aoLimpar={() => limpar(['ranking'])}>
          <FiltroSelect rotulo="Tipo" valor={f.tipo ?? ''} opcoes={TIPOS.map((t) => ({ valor: t.tipo, rotulo: t.rotulo }))} aoMudar={(v) => definir({ tipo: v, fila: v })} />
          <FiltroSelect rotulo="Faixa" valor={f.faixa ?? ''} opcoes={(['alto', 'medio', 'baixo'] as Faixa[]).map((x) => ({ valor: x, rotulo: FAIXA[x].rotulo }))} aoMudar={(v) => mudar('faixa', v)} />
          {perfil.papel !== 'gerente' && <FiltroSelect rotulo="Região" valor={f.regiao ?? ''} opcoes={regioes.map((r) => ({ valor: r, rotulo: r }))} aoMudar={(v) => mudar('regiao', v)} />}
          <FiltroSelect rotulo="Vendedor" valor={f.vendedor ?? ''} opcoes={vendedores.map((v) => ({ valor: v, rotulo: v }))} aoMudar={(v) => mudar('vendedor', v)} />
          <label className="flex flex-col gap-1 text-[12px] font-medium text-tinta-3">
            <Termo contexto="auditoria-item">Situação</Termo>
            <select value={f.situacao ?? ''} onChange={(e) => mudar('situacao', e.target.value || null)}
              className="h-9 min-w-[150px] rounded-sm bg-superficie px-2 text-[14px] font-normal text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
              <option value="">Abertos</option>
              {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
            </select>
          </label>
          <FiltroSelect rotulo="Prazo" valor={f.prazo ?? ''} opcoes={PRAZOS} aoMudar={(v) => mudar('prazo', v)} />
        </BarraFiltros>
        <div className="mt-5">
          <Abas rotulo="Rankings" itens={RANKINGS.map((r) => ({ rotulo: r.rotulo, ativo: ranking === r.chave, aoClicar: () => mudar('ranking', r.chave),
            contador: r.chave === 'itens' ? filtrados.length : r.chave === 'clientes' ? clientes.length : scoreVend.length }))} />
        </div>
        <div className="mt-5" id="ranking-itens">
          {ranking === 'itens' && (
            <>
              <Dica texto={explicar('Itens por score', 'auditoria')}><h3 className="mb-3 text-[16px]">{tituloItens}</h3></Dica>
              <TabelaDados contexto="auditoria-item" dados={filtrados} colunas={colItens} rotulo="Ranking de itens" arquivo="auditoria-itens" placeholderBusca="Buscar caso, cliente ou vendedor"
                ordemInicial={[{ id: 'score', desc: true }, { id: 'valor', desc: true }]} linhaDestacada={venceLogo}
                aoClicarLinha={(a) => navegar(`/auditoria/anomalias/${a.codigo}`)}
                vazio={<EstadoVazio titulo="Nenhum caso com estes filtros" texto="Limpe os filtros para ver todos os casos." />} />
            </>
          )}
          {ranking === 'clientes' && (
            <>
              <Dica texto={explicar('Cliente lidera', 'auditoria')}><h3 className="mb-3 text-[16px]">{clientes.length ? `${clientes[0].cliente} lidera, com score ${clientes[0].score}` : 'Nenhum cliente com caso aberto'}</h3></Dica>
              <TabelaDados contexto="auditoria-cliente" dados={clientes} colunas={colClientes} rotulo="Ranking de clientes" arquivo="auditoria-clientes" placeholderBusca="Buscar cliente"
                ordemInicial={[{ id: 'score', desc: true }, { id: 'valor', desc: true }]}
                vazio={<EstadoVazio titulo="Nenhum cliente com caso aberto" texto="O score do cliente usa só os itens abertos." />} />
            </>
          )}
          {ranking === 'vendedores' && (
            vend.error ? <Erro mensagem={(vend.error as Error).message} /> : !vend.data ? <Carregando /> : (
              <>
                <Dica texto={explicar('Vendedores com score alto', 'auditoria')}><h3 className="mb-3 text-[16px]">{`${scoreVend.filter((v) => v.score >= CORTE_ALTO).length} de ${plural(scoreVend.length, 'vendedor', 'vendedores')} com score alto`}</h3></Dica>
                <TabelaDados contexto="auditoria-vendedor" dados={scoreVend} colunas={colVendedores} rotulo="Ranking de vendedores" arquivo="auditoria-vendedores" placeholderBusca="Buscar vendedor"
                  ordemInicial={[{ id: 'score', desc: true }]} vazio={<EstadoVazio titulo="Nenhum vendedor com estes filtros" />} />
                <div className="mt-3"><Nota>Margem incremental e verba de {PERIODO_ROTULO}, na mesma base de Verbas · Vendedores. O vendedor não vê o próprio score.</Nota></div>
              </>
            )
          )}
        </div>
      </Cartao>

      <div className="grid gap-6 lg:grid-cols-2">
        <Histograma itens={filtrados} />
        <Cartao rotulo="Como calculamos o score">
          <CabecalhoCartao titulo="Como o score é montado" contexto="auditoria" sub="De 0 a 100, por item; o cliente e o vendedor têm regras próprias" />
          <ComoCalculamos titulo="Como calculamos" aberto>
            <p><b>Sinal forte, 60 pontos</b> (só um conta): foto de evidência a mais de 5 km da loja ou fora da janela da ação (geotag), evidência repetida com nota abaixo de 50, queda de mais de 10% no mês seguinte à apuração, clawback sem devolução, base paralela, evidência inválida.</p>
            <p><b>Valor:</b> +10 de R$ 20 mil a R$ 100 mil; +20 acima de R$ 100 mil.</p>
            <p><b>Prazo:</b> +10 se a nota de crédito pode sair ou o prazo de decisão vence em até {DIAS_PRAZO_CURTO} dias.</p>
            <p><b>Cliente:</b> +10 se a classe de crédito é 5 ou 6.</p>
            <p><b>Faixas:</b> {CORTE_ALTO} ou mais Alto (abre caso); {CORTE_MEDIO} a {CORTE_ALTO - 1} Médio (fila de revisão); abaixo de {CORTE_MEDIO} Baixo (só registro).</p>
            <p><b>Cliente:</b> maior score entre os itens abertos; desempate pelo valor em risco.</p>
            <p><b>Vendedor:</b> 10 por recusa por evidência inválida desde jan/2025 (até 30) + 20 por caso aberto ou confirmado da conta, fora os de evidência inválida (até 40) + 30 se a margem incremental ficou abaixo da verba usada em {PERIODO_ROTULO}.</p>
            <p><b>Retido:</b> valor da ação com evidência suspeita, que não entra na extração para nota de crédito (NC) até a decisão do Controller.</p>
            <p><b>Evitado:</b> valor retido antes da nota de crédito mais o recuperado nos casos decididos desde jan/2025.</p>
          </ComoCalculamos>
        </Cartao>
      </div>
    </>
  )
}
