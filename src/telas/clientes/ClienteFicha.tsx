/** Cliente 360 · Ficha (versão de portfólio: só o Resumo): "Como está este cliente e o que fazer agora?". */
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Eye } from 'lucide-react'
import {
  BarraComMarcos, Botao, CabecalhoCartao, Cartao, Carregando, ComoCalculamos, EstadoVazio, Erro,
  GradeKpis, KpiCard, StatusBadge, TabelaSimples, VerComoTabela, nomeSegmento,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import {
  todasAsLinhas, useConsulta, type AcaoLinha, type CampanhaClienteLinha, type CarteiraLinha, type ClienteLinha, type RoiLinha,
} from '@/dados/consulta'
import { calcularSubida, volumesDeClientes } from '@/dados/segmento'
import { STATUS_ACAO } from '@/dados/acao'
import { supabase, exigir } from '@/lib/supabase'
import { CONTEXTO, SeloComDica } from '@/componentes/politicaComum'
import { ProximaMelhorAcao } from '@/copiloto/ProximaMelhorAcao'
import { brl, brlCentavos, inteiroBR, litros, mesAno, pct, plural } from '@/lib/formato'
import { CAMPANHA_ATIVA, PERIODO_FIM, PERIODO_INICIO, HOJE } from '@/lib/datas'
import { PERSONAS } from '@/lib/perfis'
import { Migalhas } from '@/shell/Layout'
import { useTrocarPerfil } from '@/shell/SeletorPerfil'
import { EN, tr } from '@/lib/idioma'
import { traduzirRotulo } from '@/lib/dadosEn'

const PISOS: Record<string, number> = { PLATINUM: 30000, GOLD: 10000, SILVER: 4000, BRONZE: 1000 }
const DESCONTO_BASE: Record<string, number> = { PLATINUM: 0.06, GOLD: 0.05, SILVER: 0.035, BRONZE: 0.02, COPPER: 0 }
const PRAZO: Record<string, number> = { PLATINUM: 63, GOLD: 56, SILVER: 42, BRONZE: 35, COPPER: 28 }
// valores de referência dos exemplos: lista R$ 18,00/L e custo R$ 11,00/L
const LISTA_REF = 18
const CUSTO_REF = 11
/** Subcontexto das dicas no Cliente 360, onde alguns rótulos mudam de sentido. */
const CONTEXTO_CLIENTE = 'politica-cliente'

interface Ficha {
  c: ClienteLinha
  meses: { mes: string; litros: number }[]
  politica: { trimestre: string; desconto_base: number; desconto_extras: number; desconto_total: number }[]
  indicadores: { indicador: string; atingido: boolean; valor: number | null }[]
  carteira: CarteiraLinha[]
  acoes: AcaoLinha[]
  campanha: CampanhaClienteLinha | null
  roi: RoiLinha[]
}

async function buscarFicha(codigo: string): Promise<Ficha | null> {
  const c = exigir<ClienteLinha | null>(await supabase.from('v_f4_cliente').select('*').eq('codigo', codigo).maybeSingle())
  if (!c) return null
  const [vendas, politica, indicadores, carteira, acoes, campanha, roi] = await Promise.all([
    todasAsLinhas<{ mes: string; litros: number }>((de, ate) => supabase.from('venda_mensal').select('mes, litros, sku_id').eq('cliente_id', c.id).gte('mes', '2024-11-01').order('mes').order('sku_id').range(de, ate)),
    supabase.from('politica_cliente').select('trimestre, desconto_base, desconto_extras, desconto_total').eq('cliente_id', c.id).order('trimestre', { ascending: false }).limit(4),
    supabase.from('indicador_apuracao').select('indicador, atingido, valor').eq('cliente_id', c.id).eq('trimestre', '2026T3'),
    supabase.from('v_f4_carteira').select('*').eq('cliente_id', c.id).order('competencia', { ascending: false }),
    supabase.from('v_f4_acao').select('*').eq('cliente_id', c.id).order('criada_em', { ascending: false }),
    supabase.from('v_f4_campanha_cliente').select('*').eq('cliente_id', c.id).eq('campanha_codigo', CAMPANHA_ATIVA).maybeSingle(),
    supabase.from('v_f4_roi').select('*').eq('cliente_id', c.id),
  ])
  const porMes = new Map<string, number>()
  vendas.forEach((v) => porMes.set(v.mes, (porMes.get(v.mes) ?? 0) + Number(v.litros)))
  return {
    c, meses: [...porMes.entries()].sort().map(([mes, l]) => ({ mes, litros: Math.round(l) })),
    politica: exigir(politica), indicadores: exigir(indicadores), carteira: exigir(carteira), acoes: exigir(acoes),
    campanha: exigir(campanha), roi: exigir(roi),
  }
}


export default function ClienteFicha() {
  const { codigo = '' } = useParams()
  const trocar = useTrocarPerfil()
  const q = useConsulta(['ficha', codigo], () => buscarFicha(codigo))
  const subida = useConsulta(['subida', codigo], async () => {
    const c = q.data?.c
    if (!c?.proximo_segmento) return null
    const v = (await volumesDeClientes([c.id])).get(c.id)!
    return { v, s: calcularSubida(v, PISOS[c.proximo_segmento]) }
  }, Boolean(q.data))
  const [comoTabela, setComoTabela] = useState(false)

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading) return <Carregando />
  const f = q.data
  if (!f) return <EstadoVazio titulo={tr(`Cliente ${codigo} fora do seu escopo ou inexistente.`, `Customer ${codigo} is outside your scope or does not exist.`)}
    texto={tr('Vendedor vê só a própria carteira; gerente, a própria região.', 'Sales reps see only their own portfolio; managers, their own region.')} />
  const c = f.c
  const s = subida.data?.s
  const v = subida.data?.v
  const verbasComSaldo = f.carteira.filter((x) => Number(x.disponivel) > 0 && x.validade >= HOJE).length
  const pol = f.politica[0]
  const roiAno = f.roi.filter((r) => r.fim >= PERIODO_INICIO && r.fim <= PERIODO_FIM)
  const custoAno = roiAno.reduce((t, r) => t + Number(r.custo), 0)
  const roiLiq = custoAno ? roiAno.reduce((t, r) => t + Number(r.mi_liquida), 0) / custoAno - 1 : null
  const roiIng = custoAno ? roiAno.reduce((t, r) => t + Number(r.mi_ingenua), 0) / custoAno - 1 : null
  const camp = f.campanha
  const abertas = f.acoes.filter((a) => !['nc_emitida', 'roi_fechado', 'reprovada', 'cancelada'].includes(a.status))
  const extras = pol ? Number(pol.desconto_extras) : 0
  const precoHoje = LISTA_REF * (1 - Number(pol?.desconto_total ?? 0))
  const descProx = c.proximo_segmento ? Math.min(0.09, DESCONTO_BASE[c.proximo_segmento] + extras) : null
  const precoProx = descProx !== null ? LISTA_REF * (1 - descProx) : null
  // custo de referência e margem: na versão de portfólio só o Vendedor abre o Cliente 360, e ele não vê margem
  const veMargem = false
  // persona do próprio cliente da ficha (nas personas de cliente, o cargo guarda o nome do cliente)
  const personaCliente = PERSONAS.find((p) => p.papel === 'cliente' && p.cargo === c.nome_fantasia)

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Cliente 360', 'Customer 360'), para: '/clientes' }, { rotulo: `${c.codigo} ${c.nome_fantasia}` }]} />
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="text-[28px] leading-tight tracking-[-0.028em]">{c.nome_fantasia}</h1><SeloComDica codigo={c.segmento} grande /></div>
          <p className="mt-2 text-tinta-2"><span className="num">{c.codigo}</span> · {c.canal} · {c.tipo_loja} · {c.cidade}/{c.uf} · {tr('vendedor', 'sales rep')} {c.vendedor} · {tr('classe de crédito', 'credit class')} {c.classe_risco}</p>
          <p className="mt-1 text-[13px] text-tinta-3">{tr('Como está este cliente e o que fazer agora?', 'How is this customer doing, and what should you do now?')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Botao icone={<Eye aria-hidden className="h-4 w-4" />} disabled={!personaCliente}
            title={personaCliente ? undefined : tr(
              `Na demo, o portal do parceiro está disponível para ${PERSONAS.filter((p) => p.papel === 'cliente').map((p) => p.cargo).join(' e ')}`,
              `In the demo, the Partner Portal is available for ${PERSONAS.filter((p) => p.papel === 'cliente').map((p) => p.cargo).join(' and ')}`,
            )}
            onClick={() => { if (personaCliente) void trocar(personaCliente) }}>{tr('Ver como o cliente vê', 'View as the customer sees it')}</Botao>
        </div>
      </header>

      <GradeKpis colunas={5}>
        <KpiCard rotulo={tr('Média de 3 meses (MM3)', '3-month average')} dica={explicar('MM3 de novembro', CONTEXTO_CLIENTE)} valor={litros(c.mm3)}
          comparacao={v ? tr(`ago ${inteiroBR(v.ago)} · set ${inteiroBR(v.set)} · out ${inteiroBR(v.out)}`, `Aug ${inteiroBR(v.ago)} · Sep ${inteiroBR(v.set)} · Oct ${inteiroBR(v.out)}`) : undefined} />
        <KpiCard rotulo={c.proximo_segmento ? tr(`Compra necessária para ${nomeSegmento(c.proximo_segmento)}`, `Purchase needed for ${nomeSegmento(c.proximo_segmento)}`) : tr('Segmento', 'Tier')} dica={explicar(c.proximo_segmento ? 'Compra para subir' : 'Segmento no topo', CONTEXTO_CLIENTE)} valor={s ? litros(s.necessarioNov) : c.proximo_segmento ? '...' : tr('Topo', 'Top')}
          comparacao={s && v ? <span>{tr('em novembro: comprou', 'in November: bought')} <span className="num">{litros(v.novParcial)}</span></span> : tr('nível mais alto da régua', 'top tier')} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo={tr('Verba disponível', 'Available allowance')} dica={explicar('Verba disponível', CONTEXTO_CLIENTE)} valor={brl(c.verba_disponivel)} para={`/verbas/carteira?q=${encodeURIComponent(c.nome_fantasia)}`} comparacao={plural(verbasComSaldo, tr('verba com saldo', 'allowance with balance'), tr('verbas com saldo', 'allowances with balance'))} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo={tr('ROI líquido das ações do ano', "Net ROI of this year's actions")} dica={explicar('ROI líquido das ações do ano', CONTEXTO_CLIENTE)} valor={roiLiq === null ? tr('n/d', 'n/a') : pct(roiLiq, 0, true)} destaque={roiLiq !== null}
          comparacao={roiIng === null ? tr('nenhuma ação com ROI fechado em 2026', 'no action with closed ROI in 2026') : <>{tr('ingênuo', 'naive')} <span className="num">{pct(roiIng, 0, true)}</span> · {plural(roiAno.length, tr('ação', 'action'), tr('ações', 'actions'))}</>} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo={tr('Atingimento da campanha', 'Campaign attainment')} dica={explicar('Atingimento da campanha', CONTEXTO_CLIENTE)} valor={camp ? pct(Number(camp.realizado_litros) / Number(camp.meta_litros)) : tr('n/d', 'n/a')} para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}
          comparacao={camp ? <>Q4 Volume Premium · {tr('projeção', 'projected')} <span className="num">{pct(Number(camp.projecao_litros) / Number(camp.meta_litros))}</span></> : undefined} />
      </GradeKpis>

      {(
        <>
          <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Cartao rotulo={tr('Segmento', 'Tier')}>
              <CabecalhoCartao titulo={!c.piso_proximo ? tr(`MM3 de ${litros(c.mm3)} no topo da régua`, `3-month average of ${litros(c.mm3)}, top tier`)
                : s && v ? tr(`Precisa comprar ${litros(s.necessarioNov)} em novembro para subir para ${nomeSegmento(c.proximo_segmento)}`, `Needs to buy ${litros(s.necessarioNov)} in November to move up to ${nomeSegmento(c.proximo_segmento)}`)
                  : tr(`Média de 3 meses a ${litros(c.faltam_mm3)} do piso ${nomeSegmento(c.proximo_segmento)}`, `3-month average ${litros(c.faltam_mm3)} below the ${nomeSegmento(c.proximo_segmento)} floor`)}
                dica={explicar(c.piso_proximo ? 'Faltam para subir' : 'Segmento no topo', CONTEXTO_CLIENTE)}
                sub={c.piso_proximo
                  ? tr(
                    `Média de 3 meses (MM3) de ${litros(c.mm3)}; o piso ${nomeSegmento(c.proximo_segmento)} é ${litros(c.piso_proximo)} · status: ${c.status_segmento}`,
                    `3-month average of ${litros(c.mm3)}; the ${nomeSegmento(c.proximo_segmento)} floor is ${litros(c.piso_proximo)} · status: ${traduzirRotulo(c.status_segmento)}`,
                  )
                  : `Status: ${traduzirRotulo(c.status_segmento)}`} />
              {c.piso_proximo && (
                <div className="mt-6">
                  <VerComoTabela tabela={<TabelaSimples contexto={CONTEXTO_CLIENTE} cabecalho={[tr('Medida', 'Measure'), tr('Litros por mês', 'Liters per month')]} linhas={[
                    [tr('MM3 do cliente', "Customer's 3-month average"), litros(c.mm3)],
                    ...(PISOS[c.segmento] + 1 > 1 ? [[tr(`Piso ${nomeSegmento(c.segmento)}`, `${nomeSegmento(c.segmento)} floor`), litros(PISOS[c.segmento] + 1)]] : []),
                    [tr(`Piso ${nomeSegmento(c.proximo_segmento)}`, `${nomeSegmento(c.proximo_segmento)} floor`), litros(c.piso_proximo)],
                  ]} />}>
                    <Dica texto={explicar('Régua do segmento', CONTEXTO)}><div><BarraComMarcos valor={Number(c.mm3)} maximo={Number(c.piso_proximo) * 1.15} rotulo={tr(`MM3 ${litros(c.mm3)}; piso ${nomeSegmento(c.proximo_segmento)} ${litros(c.piso_proximo)}`, `3-month average ${litros(c.mm3)}; ${nomeSegmento(c.proximo_segmento)} floor ${litros(c.piso_proximo)}`)}
                      marcos={[{ valor: PISOS[c.segmento] + 1, rotulo: `${nomeSegmento(c.segmento)} ${inteiroBR(PISOS[c.segmento] + 1)}` }, { valor: Number(c.piso_proximo), rotulo: `${nomeSegmento(c.proximo_segmento)} ${inteiroBR(c.piso_proximo)}` }].filter((m) => m.valor > 1)} /></div></Dica>
                  </VerComoTabela>
                </div>
              )}
              {s && v && (
                <Dica texto={explicar('Ritmo de novembro', CONTEXTO_CLIENTE)}><p className="mt-4 text-[14px]">{EN
                  ? <>Already bought <span className="num">{litros(v.novParcial)}</span> in November. At the current pace, the month closes at <b className="num">{litros(s.ritmoNov)}</b>{s.faltamNoRitmo > 0 ? <>, still <b className="num">{litros(s.faltamNoRitmo)}</b> short of {nomeSegmento(c.proximo_segmento)}.</> : ', and the pace is enough to move up.'}</>
                  : <>Já comprou <span className="num">{litros(v.novParcial)}</span> em novembro. No ritmo atual, o mês fecha em <b className="num">{litros(s.ritmoNov)}</b>{s.faltamNoRitmo > 0 ? <>, e faltam <b className="num">{litros(s.faltamNoRitmo)}</b> para o {nomeSegmento(c.proximo_segmento)}.</> : ', e o ritmo basta para subir.'}</>}</p></Dica>
              )}
              <div className="mt-4">
                <ComoCalculamos>
                  {v && s && <><p>{tr('MM3', '3-month average')} = ({inteiroBR(v.ago)} + {inteiroBR(v.set)} + {inteiroBR(v.out)}) ÷ 3 = {litros(s.mm3)} → {nomeSegmento(c.segmento)}</p>
                    <p>{tr(`Para ${nomeSegmento(c.proximo_segmento)} no próximo fechamento`, `For ${nomeSegmento(c.proximo_segmento)} at the next close`)}: {inteiroBR(v.set)} + {inteiroBR(v.out)} + X &gt; {inteiroBR(3 * PISOS[c.proximo_segmento ?? ''])} → X ≥ {litros(s.necessarioNov)}</p></>}
                  {pol && <p>{tr(
                    `Desconto hoje: base ${pct(pol.desconto_base, 1)} + extras ${pct(pol.desconto_extras, 1)} = ${pct(pol.desconto_total, 1)} (teto 9%)`,
                    `Discount today: base ${pct(pol.desconto_base, 1)} + extras ${pct(pol.desconto_extras, 1)} = ${pct(pol.desconto_total, 1)} (9% cap)`,
                  )}</p>}
                  {pol && <p>{tr('Preço líquido de referência', 'Reference net price')}: {brlCentavos(LISTA_REF)} × (1 − {pct(pol.desconto_total, 1)}) = {brlCentavos(precoHoje)}/L{veMargem && <> · {tr('margem', 'margin')} {pct((precoHoje - CUSTO_REF) / precoHoje, 1)}</>}</p>}
                  {descProx !== null && precoProx !== null && <p>{tr(`No ${nomeSegmento(c.proximo_segmento)} com os mesmos extras`, `At ${nomeSegmento(c.proximo_segmento)} with the same extras`)}: {pct(descProx, 1)} → {brlCentavos(precoProx)}/L{veMargem && <> · {tr('margem', 'margin')} {pct((precoProx - CUSTO_REF) / precoProx, 1)}</>} · {tr('prazo', 'payment terms')} {PRAZO[c.segmento]} → {PRAZO[c.proximo_segmento ?? '']} {tr('dias', 'days')}</p>}
                  <p>{veMargem ? tr('Lista R$ 18,00/L e custo R$ 11,00/L', 'List R$ 18.00/L and cost R$ 11.00/L') : tr('Lista R$ 18,00/L', 'List R$ 18.00/L')}: {tr('preço de lista e custo de referência usados nos exemplos desta demonstração.', "reference list price and cost used in this demo's examples.")}</p>
                </ComoCalculamos>
              </div>
            </Cartao>
            <Cartao rotulo={tr('Próxima melhor ação', 'Next best action')}>
              <CabecalhoCartao titulo={tr('Próxima melhor ação', 'Next best action')} contexto={CONTEXTO_CLIENTE} dica={explicar('Próxima melhor ação', CONTEXTO_CLIENTE)}
                sub={tr('Pelas regras do Copiloto, ordenadas pelo valor em jogo', 'Based on Copilot rules, sorted by value at stake')} />
              <ProximaMelhorAcao clienteId={c.id} codigo={c.codigo} />
              <h3 className="mb-2 mt-6 text-[14px]"><Termo contexto={CONTEXTO_CLIENTE} dica={explicar('Ações abertas', CONTEXTO_CLIENTE)}>{tr('Ações abertas', 'Open actions')}</Termo></h3>
              {abertas.length === 0 ? <p className="text-[13px] text-tinta-2">{tr('Nenhum em aberto.', 'None open.')}</p> : (
                <ul className="flex flex-col gap-2 text-[14px]">
                  {abertas.map((a) => <li key={a.codigo} className="flex items-center gap-2"><Link to={`/verbas/acoes/${a.codigo}`} className="num font-semibold underline underline-offset-[3px] hover:text-acento">{a.codigo}</Link>{a.tipo_nome}<span className="ml-auto"><StatusBadge tom={STATUS_ACAO[a.status]?.tom ?? 'neutro'} contexto="acoes">{STATUS_ACAO[a.status]?.rotulo}</StatusBadge></span></li>)}
                </ul>
              )}
            </Cartao>
          </section>
          <Cartao rotulo={tr('Litros por mês', 'Liters per month')}>
            <CabecalhoCartao titulo={tr('Litros por mês, últimos 24 meses', 'Liters per month, last 24 months')} contexto={CONTEXTO_CLIENTE} dica={explicar('Litros por mês, últimos 24 meses', CONTEXTO_CLIENTE)}
              sub={tr('Novembro/2026 parcial, até o dia 8', 'November 2026 partial, through the 8th')}
              acao={<button type="button" className="link-acento" aria-pressed={comoTabela} onClick={() => setComoTabela((x) => !x)}>{comoTabela ? tr('Ver como gráfico', 'View as chart') : tr('Ver como tabela', 'View as table')}</button>} />
            {comoTabela ? (
              <div className="max-h-[320px] overflow-y-auto">
                <TabelaSimples contexto={CONTEXTO_CLIENTE} cabecalho={[tr('Mês', 'Month'), tr('Litros', 'Liters')]} linhas={f.meses.map((m) => [mesAno(m.mes), inteiroBR(m.litros)])} />
              </div>
            ) : (
              <div className="h-[220px]" role="img" aria-label={tr('Gráfico de litros por mês', 'Liters per month chart')}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={f.meses.map((m) => ({ ...m, rotulo: mesAno(m.mes) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#F0ECE6" />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: '#736D66' }} tickLine={false} axisLine={{ stroke: '#E8E3DC' }} interval={2} />
                    <YAxis tick={{ fontSize: 11, fill: '#736D66' }} tickLine={false} axisLine={false} tickFormatter={(x: number) => inteiroBR(x)} width={56} />
                    <Tooltip formatter={(x: number) => [litros(x), tr('Litros', 'Liters')]} cursor={{ fill: 'rgba(29,27,25,0.04)' }} />
                    <Bar dataKey="litros" fill="#1D1B19" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Cartao>
        </>
      )}

    </>
  )
}
