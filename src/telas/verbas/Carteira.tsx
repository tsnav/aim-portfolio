/** Verbas · Carteira (6.7): "Quanto há para investir, quanto já está comprometido e o que vence?". */
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  BadgePrazo, BotaoLink, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Chip, Erro, GradeKpis, KpiCard, LinkAcento, Nota, SeloSegmento, Timeline,
  TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { explicar } from '@/lib/glossario'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useCarteiraAberta, useCarteiraResumo, useConsulta, useKpisDiretoria, type CarteiraLinha } from '@/dados/consulta'
import { supabase, exigir } from '@/lib/supabase'
import { brl, data, dataCurta, inteiroBR, pct } from '@/lib/formato'
import { prazoSla } from '@/lib/datas'
import { criaAcao, veTudo } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { BlocoContratos } from './Contratos'
import { EN, tr } from '@/lib/idioma'

/** Nome do grupo em português: chave da dica no glossário. */
const GRUPOS_PT = { acordos: 'Acordos Comerciais', promocao: 'Promoção e Ativação' } as const
const GRUPOS: Record<keyof typeof GRUPOS_PT, string> = {
  acordos: tr('Acordos Comerciais', 'Commercial Agreements'),
  promocao: tr('Promoção e Ativação', 'Promotion & Activation'),
}
const CTX = 'campanhas-carteira'
const ORIGEM: Record<string, string> = { campanha: tr('Campanha', 'Campaign'), orcamento: tr('Orçamento de trade', 'Trade budget'), jbp: 'JBP' }

/**
 * "NC emitida" conta a data da nota de crédito (jan a out), enquanto a cascata do GTN conta a competência da verba.
 * Parte das NCs de 2026 quita verbas com competência 2025; somamos essa parte por grupo para explicar na tela
 * por que a NC emitida de Acordos Comerciais supera o investido da cascata. Mesmo escopo de RLS da carteira.
 */
function useNcDeVerbasAnteriores() {
  return useConsulta(['carteira-nc-anterior'], async () => {
    const linhas = exigir<{ valor: number; verba: { competencia: string; tv: { grupo: string } | null } }[]>(
      await supabase.from('movimento_verba').select('valor, verba:verba_id!inner(competencia, tv:tipo_verba(grupo))')
        .eq('tipo', 'nc_emitida').gte('data', '2026-01-01').lte('data', '2026-10-31').lt('verba.competencia', '2026-01-01'))
    return linhas.reduce<Record<string, number>>((acc, l) => {
      const g = l.verba.tv?.grupo ?? 'outro'
      return { ...acc, [g]: (acc[g] ?? 0) + Number(l.valor) }
    }, {})
  })
}

function Extrato({ v, aoFechar }: { v: CarteiraLinha; aoFechar: () => void }) {
  const perfil = usePerfil()
  const mov = useConsulta(['extrato', v.verba_id], async () => exigir<{ id: number; data: string; tipo: string; valor: number; descricao: string }[]>(
    await supabase.from('movimento_verba').select('id, data, tipo, valor, descricao').eq('verba_id', v.verba_id).lte('data', '2026-11-08').order('data')))
  const sinal: Record<string, string> = { credito: '+', estorno_reserva: '+', reserva: '−', nc_emitida: '', expiracao: '−', ajuste: '−', compensacao: '−' }
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={`${v.cliente} · ${v.tipo_nome}`}
      sub={tr(`${v.codigo} · origem: ${v.campanha ?? ORIGEM[v.origem]} · validade ${data(v.validade)}`, `${v.codigo} · source: ${v.campanha ?? ORIGEM[v.origem]} · expires ${data(v.validade)}`)}
      rodape={criaAcao(perfil.papel) && Number(v.disponivel) > 0 ? <BotaoLink para={`/verbas/acoes/nova?verba=${v.codigo}`} variante="primario">{tr('Criar ação com esta verba', 'Create action with this allowance')}</BotaoLink> : <LinkAcento para={`/clientes/${v.cliente_codigo}`}>{tr('Abrir o cliente', 'Open customer')}</LinkAcento>}>
      <div className="grid grid-cols-3 gap-3">
        {[[tr('Recebido', 'Received'), v.valor, 'Recebido'], [tr('Comprometido', 'Committed'), v.comprometido, 'Comprometido na verba'], [tr('Disponível', 'Available'), v.disponivel, 'Disponível na verba']].map(([r, x, chave]) => (
          <div key={r as string} className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo dica={explicar(chave as string, CTX)}>{r}</Termo></span><b className="num block text-[20px]">{brl(x as number)}</b></div>
        ))}
      </div>
      <section aria-label={tr('Extrato', 'Statement')}><h3 className="mb-3 text-[14px]"><Termo contexto={CTX} dica={explicar('Extrato', CTX)}>{tr('Extrato', 'Statement')}</Termo></h3>
        {mov.isLoading ? <Carregando /> : <Timeline itens={(mov.data ?? []).map((m) => ({ quando: dataCurta(m.data), texto: <>{m.descricao} · <b className="num">{sinal[m.tipo]}{brl(m.valor)}</b></> }))} />}
      </section>
    </PainelLateral>
  )
}

export default function Carteira() {
  const perfil = usePerfil()
  const [params, setParams] = useSearchParams()
  const resumo = useCarteiraResumo()
  const carteira = useCarteiraAberta()
  const kpis = useKpisDiretoria()
  const anterior = useNcDeVerbasAnteriores()
  const grupo = params.get('grupo') as 'acordos' | 'promocao' | null
  const vence = params.get('vence') === '30'
  const painel = params.get('painel')

  function alternar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (!valor || p.get(chave) === valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const linhas = useMemo(() => (carteira.data ?? []).filter((v) => Number(v.disponivel) + Number(v.comprometido) > 0
    && (!grupo || v.grupo === grupo) && (!vence || v.dias_para_vencer <= 30)), [carteira.data, grupo, vence])

  const colunas = useMemo<Coluna<CarteiraLinha>[]>(() => [
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', CTX), accessorFn: (v) => `${v.cliente} ${v.cliente_codigo}`, exportar: (v) => v.cliente,
      cell: ({ row: { original: v } }) => <span><b className="font-semibold">{v.cliente}</b><span className="num block text-[12px] text-tinta-3">{v.cliente_codigo} · {v.vendedor}</span></span> },
    { id: 'segmento', header: tr('Segmento', 'Tier'), dica: explicar('Segmento', CTX), accessorKey: 'segmento', cell: ({ row: { original: v } }) => <SeloSegmento codigo={v.segmento} /> },
    { id: 'tipo', header: tr('Tipo', 'Type'), dica: explicar('Tipo', CTX), accessorKey: 'tipo_nome', exportar: (v) => v.tipo_nome },
    { id: 'origem', header: tr('Origem', 'Source'), dica: explicar('Origem', CTX), accessorFn: (v) => v.campanha ?? ORIGEM[v.origem], exportar: (v) => v.campanha ?? ORIGEM[v.origem] },
    { id: 'disponivel', header: tr('Disponível', 'Available'), dica: explicar('Disponível na verba', CTX), accessorFn: (v) => Number(v.disponivel), alinhar: 'direita', exportar: (v) => v.disponivel, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'comprometido', header: tr('Comprometido', 'Committed'), dica: explicar('Comprometido na verba', CTX), accessorFn: (v) => Number(v.comprometido), alinhar: 'direita', exportar: (v) => v.comprometido, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'validade', header: tr('Validade', 'Expires'), dica: explicar('Validade', CTX), accessorKey: 'validade', exportar: (v) => v.validade,
      cell: ({ row: { original: v } }) => <span className="flex flex-col items-start gap-1"><span className="num">{data(v.validade)}</span>{v.dias_para_vencer <= 30 && <BadgePrazo {...prazoSla(v.validade)} />}</span> },
    { id: 'acao', header: '', enableSorting: false, cell: ({ row: { original: v } }) => (criaAcao(perfil.papel) && Number(v.disponivel) > 0
      ? <span onClick={(e) => e.stopPropagation()}><BotaoLink para={`/verbas/acoes/nova?verba=${v.codigo}`}>{tr('Criar ação', 'Create action')}</BotaoLink></span> : null) },
  ], [perfil.papel])

  if (resumo.error || carteira.error) return <Erro mensagem={((resumo.error ?? carteira.error) as Error).message} />
  if (!resumo.data || !carteira.data) return <Carregando />
  const tot = (k: 'disponivel' | 'comprometido' | 'vence_30' | 'nc_emitida_periodo' | 'verbas_vence_30') => resumo.data.reduce((s, r) => s + Number(r[k]), 0)
  const clientesSaldo = new Set(carteira.data.filter((v) => Number(v.disponivel) > 0).map((v) => v.cliente_id)).size
  const abertoTotal = tot('disponivel') + tot('comprometido')
  const csAberto = resumo.data.filter((r) => r.grupo === 'acordos').reduce((s, r) => s + Number(r.disponivel) + Number(r.comprometido), 0)
  const maxGrupo = Math.max(...resumo.data.map((r) => Number(r.disponivel) + Number(r.comprometido) + Number(r.nc_emitida_periodo)), 1)
  const selecionada = carteira.data.find((v) => v.codigo === painel)
  const nv = inteiroBR(linhas.length)
  const verbasEn = `${nv} ${linhas.length === 1 ? 'allowance' : 'allowances'}`
  const titulo = vence ? tr(`${nv} verbas vencem em até 30 dias`, `${verbasEn} expiring within 30 days`)
    : grupo ? tr(`${nv} verbas de ${GRUPOS[grupo]} com saldo`, `${nv} ${GRUPOS[grupo]} ${linhas.length === 1 ? 'allowance' : 'allowances'} with a balance`)
      : tr(`${nv} verbas com saldo em aberto`, `${verbasEn} with an open balance`)

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Carteira', 'Wallet') }]} />
      <CabecalhoPagina titulo={tr('Carteira de verbas', 'Allowance wallet')} pergunta={tr('Quanto há para investir, quanto já está comprometido e o que vence?', 'How much is there to invest, how much is committed, and what is expiring?')}
        acoes={criaAcao(perfil.papel) ? <BotaoLink para="/verbas/acoes/nova" variante="primario" icone={<Plus aria-hidden className="h-4 w-4" />}>{tr('Criar ação', 'Create action')}</BotaoLink> : undefined} />
      <GradeKpis>
        <KpiCard rotulo={tr('Disponível', 'Available')} contexto={CTX} dica={explicar('Disponível', CTX)} valor={brl(tot('disponivel'))} comparacao={tr(`em ${clientesSaldo} clientes`, `across ${clientesSaldo} ${clientesSaldo === 1 ? 'customer' : 'customers'}`)} />
        <KpiCard rotulo={tr('Comprometido', 'Committed')} contexto={CTX} dica={explicar('Comprometido', CTX)} valor={brl(tot('comprometido'))} comparacao={tr('em ações em aprovação ou execução', 'in actions in approval or execution')} />
        <KpiCard rotulo={tr('NC emitida', 'Credit notes issued')} contexto={CTX} dica={explicar('NC emitida', CTX)} valor={brl(tot('nc_emitida_periodo'))} comparacao={tr('notas de crédito de jan a out 2026', 'credit notes from Jan to Oct 2026')} />
        <KpiCard rotulo={tr('Vencendo em 30 dias', 'Expiring in 30 days')} contexto={CTX} dica={explicar('Vencendo em 30 dias', CTX)} valor={brl(tot('vence_30'))} rodapeTom="atencao" para="/verbas/carteira?vence=30" comparacao={tr(`${tot('verbas_vence_30')} verbas`, `${tot('verbas_vence_30')} ${tot('verbas_vence_30') === 1 ? 'allowance' : 'allowances'}`)} />
      </GradeKpis>
      <Cartao rotulo={tr('Saldo por grupo', 'Balance by group')}>
        <CabecalhoCartao dica={explicar('Saldo por grupo', CTX)} titulo={tr(`O grupo Acordos Comerciais concentra ${pct(csAberto / (abertoTotal || 1))} do saldo em aberto da carteira`, `Commercial Agreements holds ${pct(csAberto / (abertoTotal || 1))} of the wallet's open balance`)}
          sub={tr('Barras por grupo: disponível, comprometido e NC emitida no período', 'Bars by group: available, committed and credit notes issued in the period')} />
        <VerComoTabela tabela={<TabelaSimples contexto="campanhas-carteira-grupo" cabecalho={[tr('Grupo', 'Group'), tr('Disponível', 'Available'), tr('Comprometido', 'Committed'), tr('NC emitida jan a out', 'Credit notes Jan to Oct')]} linhas={resumo.data.map((r) => [GRUPOS[r.grupo], brl(r.disponivel), brl(r.comprometido), brl(r.nc_emitida_periodo)])} />}>
        <ul className="flex flex-col gap-4">
          {resumo.data.map((r) => {
            const partes = [{ v: Number(r.disponivel), cor: 'bg-tinta', n: tr('Disponível', 'Available') }, { v: Number(r.comprometido), cor: 'bg-acento', n: tr('Comprometido', 'Committed') }, { v: Number(r.nc_emitida_periodo), cor: 'bg-acento-medio', n: tr('NC emitida', 'Credit notes issued') }]
            return (
              <li key={r.grupo}>
                <button type="button" onClick={() => alternar('grupo', r.grupo)} className="grid w-full grid-cols-[190px_1fr] items-center gap-4 text-left">
                  <span className="font-semibold"><Termo contexto="campanhas-carteira-grupo" dica={explicar(GRUPOS_PT[r.grupo], 'campanhas-carteira-grupo')}>{GRUPOS[r.grupo]}</Termo></span>
                  <span className="flex h-6 overflow-hidden rounded-sm bg-superficie-2" role="img" aria-label={partes.map((p) => `${p.n} ${brl(p.v)}`).join(', ')}>
                    {partes.map((p) => <i key={p.n} className={p.cor} style={{ width: `${(p.v / maxGrupo) * 100}%` }} />)}
                  </span>
                </button>
                <Dica texto={explicar('Valores do grupo', CTX)}><p className="num ml-[206px] mt-1 text-[12px] text-tinta-2">{tr('disp.', 'avail.')} {brl(r.disponivel)} · {tr('comp.', 'comm.')} {brl(r.comprometido)} · {tr('NC emitida', 'credit notes')} {brl(r.nc_emitida_periodo)}{(anterior.data?.[r.grupo] ?? 0) > 0 && tr(` (${brl(anterior.data?.[r.grupo])} de verbas de 2025)`, ` (${brl(anterior.data?.[r.grupo])} from 2025 allowances)`)}</p></Dica>
              </li>
            )
          })}
        </ul>
        </VerComoTabela>
        {(anterior.data?.acordos ?? 0) > 0 && <p className="mt-3 text-[13px] text-tinta-2">{tr('NC emitida conta as notas de crédito de jan a out e inclui verbas de 2025 saídas em 2026; por isso a NC emitida de Acordos Comerciais passa do investido na cascata do GTN, que conta só as verbas de competência 2026.', 'Credit notes issued counts notes from Jan to Oct and includes 2025 allowances paid in 2026; that is why Commercial Agreements credit notes exceed the amount invested in the Gross-to-Net waterfall, which counts only allowances accrued in 2026.')}</p>}
        <div className="mt-3 flex gap-4 text-[12px] text-tinta-2"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-tinta" /><Termo dica={explicar('Legenda disponível', CTX)}>{tr('Disponível', 'Available')}</Termo></span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-acento" /><Termo dica={explicar('Legenda comprometido', CTX)}>{tr('Comprometido', 'Committed')}</Termo></span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-acento-medio" /><Termo dica={explicar('Legenda NC emitida', CTX)}>{tr('NC emitida', 'Credit notes issued')}</Termo></span></div>
        {veTudo(perfil.papel) && kpis.data && <div className="mt-3"><Nota>{EN
          ? `Wallet = Commercial Agreements + Promotion & Activation. Compensation Claims do not come from the wallet (they start as claims). Total liability on the Home screen: ${brl(kpis.data.passivo_aberto)} (valid allowances + accepted claims without a credit note issued).`
          : <>Carteira = Acordos Comerciais + Promoção e Ativação. Compensações Operacionais não sai da carteira (nasce como claim). Passivo total da tela Início: {brl(kpis.data.passivo_aberto)} (verbas válidas + claims aceitos sem NC emitida).</>}</Nota></div>}
      </Cartao>
      <BlocoContratos />
      <Cartao rotulo={tr('Verbas', 'Allowances')}>
        <div className="mb-4 flex flex-wrap gap-2">
          <Chip ativo={grupo === 'acordos'} aoClicar={() => alternar('grupo', 'acordos')}>{GRUPOS.acordos}</Chip>
          <Chip ativo={grupo === 'promocao'} aoClicar={() => alternar('grupo', 'promocao')}>{GRUPOS.promocao}</Chip>
          <Chip ativo={vence} aoClicar={() => alternar('vence', '30')}>{tr('Vence em até 30 dias', 'Expires within 30 days')}</Chip>
          {(grupo || vence) && <button type="button" className="link-acento" onClick={() => setParams({}, { replace: true })}>{tr('Limpar filtros', 'Clear filters')}</button>}
        </div>
        <Dica texto={explicar('Verbas com saldo', CTX)}><h2 className="mb-3 text-[16px]">{titulo}</h2></Dica>
        <TabelaDados dados={linhas} colunas={colunas} contexto={CTX} rotulo={tr('Verbas da carteira', 'Wallet allowances')} arquivo={tr('carteira', 'wallet')} placeholderBusca={tr('Buscar cliente ou código', 'Search customer or code')}
          ordemInicial={[{ id: 'validade', desc: false }]} aoClicarLinha={(v) => alternar('painel', v.codigo)} />
      </Cartao>
      {selecionada && <Extrato v={selecionada} aoFechar={() => alternar('painel', null)} />}
    </>
  )
}
