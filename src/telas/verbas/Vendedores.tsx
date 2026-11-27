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
import { brl, milhoes, pct } from '@/lib/formato'
import { PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { Dica } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'

const MINIMO_ACOES = 10    // ações com ROI fechado para o vendedor entrar no gráfico [proposta]

interface Linha {
  id: number; nome: string; regiao: string; verba: number; custo: number; margem: number; saldo: number
  retorno: number | null; cobertura: number; medido: boolean; posicaoVerba: number
}

/** Célula de quem ainda não tem ações medidas suficientes. */
function EmMedicao() {
  return <Dica texto={explicar('Em medição', 'acoes')}><span className="text-tinta-3">em medição</span></Dica>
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
    { id: 'nome', header: 'Vendedor', accessorKey: 'nome', exportar: (l) => l.nome, cell: ({ row: { original: l } }) => <b>{l.nome}</b> },
    { id: 'regiao', header: 'Região', accessorKey: 'regiao', exportar: (l) => l.regiao },
    { id: 'verba', header: 'Verba usada', accessorKey: 'verba', alinhar: 'direita', exportar: (l) => l.verba, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'cob', header: 'Verba com ROI apurado', accessorKey: 'cobertura', alinhar: 'direita', exportar: (l) => l.cobertura, cell: ({ getValue }) => pct(getValue() as number) },
    { id: 'custo', header: 'Custo das ações medidas', accessorKey: 'custo', alinhar: 'direita', exportar: (l) => l.custo, cell: ({ row: { original: l } }) => (l.medido ? brl(l.custo) : <EmMedicao />) },
    { id: 'margem', header: 'Margem gerada', accessorKey: 'margem', alinhar: 'direita', exportar: (l) => l.margem, cell: ({ row: { original: l } }) => (l.medido ? brl(l.margem) : <EmMedicao />) },
    { id: 'ret', header: 'ROI líquido das ações medidas', accessorFn: (l) => l.retorno ?? 99, alinhar: 'direita', exportar: (l) => l.retorno ?? '',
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
  const textoCobertura = destaques.length > 0
    ? `Só ações com ROI apurado: ${destaques.map((l) => `${l.nome} tem ${pct(l.cobertura)} da verba medida`).join(' e ')}${faixaDemais ? `; os demais, de ${pct(faixaDemais[0])} a ${pct(faixaDemais[1])}` : ''}.`
    : 'Só ações com ROI apurado.'
  const emMedicao = linhas.length - medidos.length

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Por vendedor' }]} />
      <CabecalhoPagina titulo="Visão por vendedor" pergunta="Quem usa verba e gera margem?"
        extra={<Dica texto={explicar('Escopo da visão por vendedor', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">{perfil.papel === 'gerente' ? `Região ${perfil.regiaoNome}` : `${linhas.length} vendedores`} · jan a out 2026 · verba média {brl(media)}</p></Dica>} />
      <Cartao rotulo="Verba usada contra margem gerada">
        <CabecalhoCartao dica={explicar('Verba usada contra margem gerada', 'acoes')} titulo={caso ? `${caso.nome} usa ${(caso.verba / media).toFixed(2).replace('.', ',')}x a verba média e as ações dele geram menos margem do que custaram (${pct(caso.retorno, 1, true)})` : 'Entre os vendedores com ROI medido, todos geram mais margem do que gastam'}
          sub={`${textoCobertura} Cada ponto compara a margem das ações com ROI apurado ao custo dessas mesmas ações; acima da diagonal, as ações se pagaram.${emMedicao ? ` ${emMedicao} ${emMedicao === 1 ? 'vendedor' : 'vendedores'} com menos de ${MINIMO_ACOES} ações com ROI apurado ${emMedicao === 1 ? 'fica' : 'ficam'} fora.` : ''}`} />
        <VerComoTabela tabela={<TabelaSimples contexto="acoes-vend" cabecalho={['Vendedor', 'Custo das ações medidas (R$ mi)', 'Margem gerada (R$ mi)', 'Retorno']}
          linhas={medidos.map((l) => [l.nome, milhoes(l.custo), milhoes(l.margem), pct(l.retorno, 0, true)])} />}>
          <div className="h-[340px]" role="img" aria-label={`Dispersão de ${pontos.length} vendedores com ROI medido: custo das ações medidas contra margem gerada, em R$ milhões`}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 120, bottom: 20, left: 0 }}>
                <CartesianGrid stroke="#F0ECE6" />
                <XAxis type="number" dataKey="x" domain={[0, maxEixo]} tickFormatter={(v: number) => v.toFixed(1).replace('.', ',')} tick={{ fontSize: 12, fill: '#6B655E' }} label={{ value: 'custo das ações medidas (R$ mi) →', position: 'insideBottomRight', offset: -8, fontSize: 12, fill: '#57524C' }} />
                <YAxis type="number" dataKey="y" domain={[0, maxEixo]} tickFormatter={(v: number) => v.toFixed(1).replace('.', ',')} tick={{ fontSize: 12, fill: '#6B655E' }} width={44} label={{ value: 'margem (R$ mi)', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#57524C' }} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: maxEixo, y: maxEixo }]} stroke="#8C867F" strokeDasharray="4 3" label={{ value: 'margem = custo', position: 'insideTopRight', fontSize: 11, fill: '#6B655E' }} />
                <Tooltip content={({ payload }) => {
                  const p = payload?.[0]?.payload as (typeof pontos)[number] | undefined
                  return p ? <div className="rounded-md bg-superficie p-2 text-[12px] shadow-hover ring-1 ring-linha"><b>{p.nome}</b><br />custo R$ {milhoes(p.x * 1e6)} mi · margem R$ {milhoes(p.y * 1e6)} mi</div> : null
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
          {caso && <Dica texto={explicar('Losango', 'acoes')}><p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-critico"><AlertTriangle aria-hidden className="h-4 w-4" />Losango: margem abaixo do custo das ações. Em cinza, os demais vendedores medidos (todos em Ver como tabela).</p></Dica>}
        </VerComoTabela>
      </Cartao>
      <Cartao rotulo="Vendedores">
        <CabecalhoCartao titulo="Vendedores" contexto="acoes" sub={`ROI líquido das ações medidas = (margem − custo dessas ações) ÷ custo; só para quem tem pelo menos ${MINIMO_ACOES} ações com ROI apurado`} />
        <TabelaDados dados={linhas} colunas={colunas} rotulo="Vendedores" arquivo="vendedores" contexto="acoes-vend" ordemInicial={[{ id: 'verba', desc: true }]} linhaDestacada={(l) => l.medido && l.saldo < 0} porPagina={25} />
        <div className="mt-4"><ComoCalculamos>
          <p>Verba usada = verbas do período por cliente do vendedor, líquidas de expiração, ajustes e clawback a receber, + claims aceitos (mesma base da cascata: a soma dá o investimento da tela Início).</p>
          <p>Margem gerada = margem incremental líquida das ações com ROI fechado no período. Verba já medida = custo das ações com ROI fechado ÷ verba usada; o resto é verba que não se mede por ROI (descontos por meta, antecipações e outras formas) ou ações ainda em apuração.</p>
          {caso && <p>ROI líquido das ações medidas = (margem − custo) ÷ custo. Ex.: {caso.nome}: ({milhoes(caso.margem)} − {milhoes(caso.custo)}) ÷ {milhoes(caso.custo)} = {pct(caso.retorno, 1, true)}</p>}
        </ComoCalculamos></div>
      </Cartao>
    </>
  )
}
