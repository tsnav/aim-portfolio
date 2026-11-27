/**
 * Verbas · Visão por vendedor (6.15): "Quem usa verba e gera margem?".
 * Verba usada = base da cascata (fn_vendedores). Margem gerada = margem incremental líquida das ações
 * com ROI fechado. O retorno compara essa margem com o custo das mesmas ações (mesma base do ROI):
 * comparar com a verba total puniria quem ainda tem pouca verba medida.
 */
import { useMemo } from 'react'
import { CartesianGrid, LabelList, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle } from 'lucide-react'
import { CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, ComoCalculamos, Erro, StatusBadge, TabelaSimples, VerComoTabela } from '@/componentes/base'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { todasAsLinhas, useConsulta, useVendedores, type RoiLinha } from '@/dados/consulta'
import { supabase, exigir } from '@/lib/supabase'
import { brl, milhoes, numero, pct } from '@/lib/formato'
import { PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { Dica } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'

const MINIMO_ACOES = 10    // ações com ROI fechado para o vendedor entrar no gráfico [proposta]

interface Linha {
  id: number; nome: string; regiao: string; verba: number; custo: number; margem: number; saldo: number
  retorno: number | null; cobertura: number; medido: boolean; posicaoVerba: number
}

/** Célula de quem ainda não tem ações medidas suficientes. */
function EmMedicao() {
  return <Dica texto={explicar('Em medição', 'acoes')}><span className="text-tinta-3">{tr('em medição', 'being measured')}</span></Dica>
}

export default function Vendedores() {
  const perfil = usePerfil()
  const q = useVendedores()
  const cad = useConsulta(['vendedores-cadastro'], async () => exigir<{ id: number; regiao_id: number; regiao: { nome: string } | null }[]>(
    await supabase.from('vendedor').select('id, regiao_id, regiao:regiao_id(nome)')))
  const roi = useConsulta(['roi-todos'], () => todasAsLinhas<RoiLinha>((de, ate) => supabase.from('v_f4_roi').select('*').order('acao_id').range(de, ate)))

  const linhas = useMemo<Linha[]>(() => {
    const custoFechado = new Map<number, number>()
    const nFechado = new Map<number, number>()
    ;(roi.data ?? []).filter((r) => r.fim >= PERIODO_INICIO && r.fim <= PERIODO_FIM).forEach((r) => {
      custoFechado.set(r.vendedor_id, (custoFechado.get(r.vendedor_id) ?? 0) + Number(r.custo))
      nFechado.set(r.vendedor_id, (nFechado.get(r.vendedor_id) ?? 0) + 1)
    })
    const base = (q.data ?? []).map((v) => {
      const c = cad.data?.find((x) => x.id === v.vendedor_id)
      const verba = Number(v.verba)
      const margem = Number(v.margem_incremental)
      const custo = custoFechado.get(v.vendedor_id) ?? 0
      const cobertura = verba ? custo / verba : 0
      const medido = (nFechado.get(v.vendedor_id) ?? 0) >= MINIMO_ACOES && custo > 0
      return { id: v.vendedor_id, nome: v.vendedor, regiao: c?.regiao?.nome ?? '', regiaoId: c?.regiao_id, verba, custo, margem, saldo: margem - custo,
        retorno: medido ? (margem - custo) / custo : null, cobertura, medido }
    }).filter((l) => perfil.papel !== 'gerente' || l.regiaoId === perfil.regiaoId)
    const ordem = [...base].sort((a, b) => b.verba - a.verba).map((l) => l.id)
    return base.map((l) => ({
      id: l.id, nome: l.nome, regiao: l.regiao, verba: l.verba, custo: l.custo, margem: l.margem, saldo: l.saldo,
      retorno: l.retorno, cobertura: l.cobertura, medido: l.medido, posicaoVerba: ordem.indexOf(l.id) + 1,
    }))
  }, [q.data, cad.data, roi.data, perfil])

  const colunas = useMemo<Coluna<Linha>[]>(() => [
    { id: 'nome', header: tr('Vendedor', 'Sales rep'), dica: explicar('Vendedor', 'acoes-vend'), accessorKey: 'nome', exportar: (l) => l.nome, cell: ({ row: { original: l } }) => <b>{l.nome}</b> },
    { id: 'regiao', header: tr('Região', 'Region'), dica: explicar('Região', 'acoes-vend'), accessorKey: 'regiao', exportar: (l) => l.regiao },
    { id: 'verba', header: tr('Verba usada', 'Trade spend used'), dica: explicar('Verba usada', 'acoes-vend'), accessorKey: 'verba', alinhar: 'direita', exportar: (l) => l.verba, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'cob', header: tr('Verba com ROI apurado', 'Spend with measured ROI'), dica: explicar('Verba com ROI apurado', 'acoes-vend'), accessorKey: 'cobertura', alinhar: 'direita', exportar: (l) => l.cobertura, cell: ({ getValue }) => pct(getValue() as number) },
    { id: 'custo', header: tr('Custo das ações medidas', 'Cost of measured actions'), dica: explicar('Custo das ações medidas', 'acoes-vend'), accessorKey: 'custo', alinhar: 'direita', exportar: (l) => l.custo, cell: ({ row: { original: l } }) => (l.medido ? brl(l.custo) : <EmMedicao />) },
    { id: 'margem', header: tr('Margem gerada', 'Margin generated'), dica: explicar('Margem gerada', 'acoes-vend'), accessorKey: 'margem', alinhar: 'direita', exportar: (l) => l.margem, cell: ({ row: { original: l } }) => (l.medido ? brl(l.margem) : <EmMedicao />) },
    { id: 'ret', header: tr('ROI líquido das ações medidas', 'Net ROI of measured actions'), dica: explicar('ROI líquido das ações medidas', 'acoes-vend'), accessorFn: (l) => l.retorno ?? 99, alinhar: 'direita', exportar: (l) => l.retorno ?? '',
      cell: ({ row: { original: l } }) => (l.retorno === null ? <EmMedicao /> : l.retorno < 0 ? <StatusBadge tom="critico" dica={explicar('ROI negativo do vendedor', 'acoes')}>{pct(l.retorno, 0, true)}</StatusBadge> : <span>{pct(l.retorno, 0, true)}</span>) },
  ], [])

  const erro = q.error ?? cad.error ?? roi.error
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (!q.data || !cad.data || !roi.data) return <Carregando />
  const medidos = linhas.filter((l) => l.medido)
  const caso = medidos.filter((l) => l.saldo < 0).sort((a, b) => b.custo - a.custo)[0]   // maior custo medido com retorno negativo
  const media = linhas.reduce((s, l) => s + l.verba, 0) / (linhas.length || 1) || 1
  // Destaques da cena: o caso de maior custo com retorno negativo e o melhor retorno positivo; os demais ficam apagados e sem rótulo.
  const melhor = medidos.filter((l) => (l.retorno ?? 0) > 0).sort((a, b) => (b.retorno ?? 0) - (a.retorno ?? 0))[0]
  const destaques = [caso, melhor].filter((l): l is Linha => Boolean(l))
  const idsDestaque = new Set(destaques.map((l) => l.id))
  const pontos = medidos.map((l) => ({ x: l.custo / 1e6, y: l.margem / 1e6, nome: l.nome, negativo: l.saldo < 0, destaque: idsDestaque.has(l.id) }))
  const maxEixo = Math.max(...pontos.map((p) => Math.max(p.x, p.y)), 1) * 1.15
  const demais = medidos.filter((l) => !idsDestaque.has(l.id))
  const faixaDemais = demais.length > 0 ? [Math.min(...demais.map((l) => l.cobertura)), Math.max(...demais.map((l) => l.cobertura))] : null
  const textoCobertura = EN
    ? destaques.length > 0
      ? `Only actions with measured ROI: ${destaques.map((l) => `${l.nome} has ${pct(l.cobertura)} of spend measured`).join(' and ')}${faixaDemais ? `; the others, from ${pct(faixaDemais[0])} to ${pct(faixaDemais[1])}` : ''}.`
      : 'Only actions with measured ROI.'
    : destaques.length > 0
      ? `Só ações com ROI apurado: ${destaques.map((l) => `${l.nome} tem ${pct(l.cobertura)} da verba medida`).join(' e ')}${faixaDemais ? `; os demais, de ${pct(faixaDemais[0])} a ${pct(faixaDemais[1])}` : ''}.`
      : 'Só ações com ROI apurado.'
  const emMedicao = linhas.length - medidos.length

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Por vendedor', 'By sales rep') }]} />
      <CabecalhoPagina titulo={tr('Visão por vendedor', 'By sales rep')} pergunta={tr('Quem usa verba e gera margem?', 'Who uses trade spend and generates margin?')}
        extra={<Dica texto={explicar('Escopo da visão por vendedor', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">{EN
          ? `${perfil.papel === 'gerente' ? `${perfil.regiaoNome} region` : `${linhas.length} sales ${linhas.length === 1 ? 'rep' : 'reps'}`} · Jan to Oct 2026 · average spend ${brl(media)}`
          : <>{perfil.papel === 'gerente' ? `Região ${perfil.regiaoNome}` : `${linhas.length} vendedores`} · jan a out 2026 · verba média {brl(media)}</>}</p></Dica>} />
      <Cartao rotulo={tr('Verba usada contra margem gerada', 'Spend used vs. margin generated')}>
        <CabecalhoCartao dica={explicar('Verba usada contra margem gerada', 'acoes')} titulo={caso
          ? tr(`${caso.nome} usa ${numero(caso.verba / media, 2)}x a verba média e as ações dele geram menos margem do que custaram (${pct(caso.retorno, 1, true)})`, `${caso.nome} uses ${numero(caso.verba / media, 2)}x the average spend, and his actions generate less margin than they cost (${pct(caso.retorno, 1, true)})`)
          : tr('Entre os vendedores com ROI medido, todos geram mais margem do que gastam', 'Among sales reps with measured ROI, all generate more margin than they spend')}
          sub={EN
            ? `${textoCobertura} Each point compares the margin of actions with measured ROI to the cost of those same actions; above the diagonal, the actions paid off.${emMedicao ? ` ${emMedicao} sales ${emMedicao === 1 ? 'rep' : 'reps'} with fewer than ${MINIMO_ACOES} actions with measured ROI ${emMedicao === 1 ? 'is' : 'are'} left out.` : ''}`
            : `${textoCobertura} Cada ponto compara a margem das ações com ROI apurado ao custo dessas mesmas ações; acima da diagonal, as ações se pagaram.${emMedicao ? ` ${emMedicao} ${emMedicao === 1 ? 'vendedor' : 'vendedores'} com menos de ${MINIMO_ACOES} ações com ROI apurado ${emMedicao === 1 ? 'fica' : 'ficam'} fora.` : ''}`} />
        <VerComoTabela tabela={<TabelaSimples contexto="acoes-vend" cabecalho={[tr('Vendedor', 'Sales rep'), tr('Custo das ações medidas (R$ mi)', 'Cost of measured actions (R$ M)'), tr('Margem gerada (R$ mi)', 'Margin generated (R$ M)'), tr('Retorno', 'Return')]}
          linhas={medidos.map((l) => [l.nome, milhoes(l.custo), milhoes(l.margem), pct(l.retorno, 0, true)])} />}>
          <div className="h-[340px]" role="img" aria-label={tr(`Dispersão de ${pontos.length} vendedores com ROI medido: custo das ações medidas contra margem gerada, em R$ milhões`, `Scatter of ${pontos.length} sales reps with measured ROI: cost of measured actions vs. margin generated, in R$ millions`)}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 120, bottom: 20, left: 0 }}>
                <CartesianGrid stroke="#F0ECE6" />
                <XAxis type="number" dataKey="x" domain={[0, maxEixo]} tickFormatter={(v: number) => numero(v, 1)} tick={{ fontSize: 12, fill: '#6B655E' }} label={{ value: tr('custo das ações medidas (R$ mi) →', 'cost of measured actions (R$ M) →'), position: 'insideBottomRight', offset: -8, fontSize: 12, fill: '#57524C' }} />
                <YAxis type="number" dataKey="y" domain={[0, maxEixo]} tickFormatter={(v: number) => numero(v, 1)} tick={{ fontSize: 12, fill: '#6B655E' }} width={44} label={{ value: tr('margem (R$ mi)', 'margin (R$ M)'), angle: -90, position: 'insideLeft', fontSize: 12, fill: '#57524C' }} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: maxEixo, y: maxEixo }]} stroke="#8C867F" strokeDasharray="4 3" label={{ value: tr('margem = custo', 'margin = cost'), position: 'insideTopRight', fontSize: 11, fill: '#6B655E' }} />
                <Tooltip content={({ payload }) => {
                  const p = payload?.[0]?.payload as (typeof pontos)[number] | undefined
                  return p ? <div className="rounded-md bg-superficie p-2 text-[12px] shadow-hover ring-1 ring-linha"><b>{p.nome}</b><br />{EN ? `cost R$ ${milhoes(p.x * 1e6)}M · margin R$ ${milhoes(p.y * 1e6)}M` : <>custo R$ {milhoes(p.x * 1e6)} mi · margem R$ {milhoes(p.y * 1e6)} mi</>}</div> : null
                }} />
                <Scatter data={pontos.filter((p) => !p.destaque && !p.negativo)} isAnimationActive={false} fill="#D6D1CA" />
                <Scatter data={pontos.filter((p) => !p.destaque && p.negativo)} isAnimationActive={false} fill="#EDE9E4" stroke="#B5AFA8" strokeWidth={1} shape="diamond" />
                <Scatter data={pontos.filter((p) => p.destaque && !p.negativo)} isAnimationActive={false} fill="#1D1B19">
                  <LabelList dataKey="nome" position="right" style={{ fontSize: 12, fill: '#1D1B19', fontWeight: 600 }} />
                </Scatter>
                <Scatter data={pontos.filter((p) => p.destaque && p.negativo)} isAnimationActive={false} fill="#FBE7EA" stroke="#B0213A" strokeWidth={2} shape="diamond">
                  <LabelList dataKey="nome" position="right" style={{ fontSize: 12, fill: '#B0213A', fontWeight: 600 }} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          {caso && <Dica texto={explicar('Losango', 'acoes')}><p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-critico"><AlertTriangle aria-hidden className="h-4 w-4" />{tr('Losango: margem abaixo do custo das ações. Em cinza, os demais vendedores medidos (todos em Ver como tabela).', 'Diamond: margin below the cost of the actions. In gray, the other measured sales reps (all in View as table).')}</p></Dica>}
        </VerComoTabela>
      </Cartao>
      <Cartao rotulo={tr('Vendedores', 'Sales reps')}>
        <CabecalhoCartao titulo={tr('Vendedores', 'Sales reps')} dica={explicar('Vendedores', 'acoes')} contexto="acoes"
          sub={tr(`ROI líquido das ações medidas = (margem − custo dessas ações) ÷ custo; só para quem tem pelo menos ${MINIMO_ACOES} ações com ROI apurado`, `Net ROI of measured actions = (margin − cost of those actions) ÷ cost; only for reps with at least ${MINIMO_ACOES} actions with measured ROI`)} />
        <TabelaDados dados={linhas} colunas={colunas} rotulo={tr('Vendedores', 'Sales reps')} arquivo={tr('vendedores', 'sales-reps')} contexto="acoes-vend" ordemInicial={[{ id: 'verba', desc: true }]} linhaDestacada={(l) => l.medido && l.saldo < 0} porPagina={25} />
        <div className="mt-4"><ComoCalculamos>
          <p>{tr('Verba usada = verbas do período por cliente do vendedor, líquidas de expiração, ajustes e clawback a receber, + claims aceitos (mesma base da cascata: a soma dá o investimento da tela Início).', "Spend used = the period's allowances for the rep's customers, net of expirations, adjustments and clawback receivable, + accepted claims (same base as the waterfall: the total equals the investment on the Home screen).")}</p>
          <p>{tr('Margem gerada = margem incremental líquida das ações com ROI fechado no período. Verba já medida = custo das ações com ROI fechado ÷ verba usada; o resto é verba que não se mede por ROI (descontos por meta, antecipações e outras formas) ou ações ainda em apuração.', 'Margin generated = net incremental margin of actions with ROI closed in the period. Spend already measured = cost of actions with closed ROI ÷ spend used; the rest is spend not measured by ROI (target-based discounts, prebates and other forms) or actions still being settled.')}</p>
          {caso && <p>{tr('ROI líquido das ações medidas = (margem − custo) ÷ custo. Ex.:', 'Net ROI of measured actions = (margin − cost) ÷ cost. E.g.,')} {caso.nome}: ({milhoes(caso.margem)} − {milhoes(caso.custo)}) ÷ {milhoes(caso.custo)} = {pct(caso.retorno, 1, true)}</p>}
        </ComoCalculamos></div>
      </Cartao>
    </>
  )
}
