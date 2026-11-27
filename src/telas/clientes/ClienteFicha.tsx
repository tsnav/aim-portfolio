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
  if (!f) return <EstadoVazio titulo={`Cliente ${codigo} fora do seu escopo ou inexistente.`} texto="Vendedor vê só a própria carteira; gerente, a própria região." />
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
      <Migalhas itens={[{ rotulo: 'Cliente 360', para: '/clientes' }, { rotulo: `${c.codigo} ${c.nome_fantasia}` }]} />
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="text-[28px] leading-tight tracking-[-0.028em]">{c.nome_fantasia}</h1><SeloComDica codigo={c.segmento} grande /></div>
          <p className="mt-2 text-tinta-2"><span className="num">{c.codigo}</span> · {c.canal} · {c.tipo_loja} · {c.cidade}/{c.uf} · vendedor {c.vendedor} · classe de crédito {c.classe_risco}</p>
          <p className="mt-1 text-[13px] text-tinta-3">Como está este cliente e o que fazer agora?</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Botao icone={<Eye aria-hidden className="h-4 w-4" />} disabled={!personaCliente}
            title={personaCliente ? undefined : `Na demo, o portal do parceiro está disponível para ${PERSONAS.filter((p) => p.papel === 'cliente').map((p) => p.cargo).join(' e ')}`}
            onClick={() => { if (personaCliente) void trocar(personaCliente) }}>Ver como o cliente vê</Botao>
        </div>
      </header>

      <GradeKpis colunas={5}>
        <KpiCard rotulo="Média de 3 meses (MM3)" dica={explicar('MM3 de novembro', CONTEXTO_CLIENTE)} valor={litros(c.mm3)} comparacao={v ? `ago ${inteiroBR(v.ago)} · set ${inteiroBR(v.set)} · out ${inteiroBR(v.out)}` : undefined} />
        <KpiCard rotulo={c.proximo_segmento ? `Compra necessária para ${nomeSegmento(c.proximo_segmento)}` : 'Segmento'} dica={explicar(c.proximo_segmento ? 'Compra para subir' : 'Segmento no topo', CONTEXTO_CLIENTE)} valor={s ? litros(s.necessarioNov) : c.proximo_segmento ? '...' : 'Topo'}
          comparacao={s && v ? <span>em novembro: comprou <span className="num">{litros(v.novParcial)}</span></span> : 'nível mais alto da régua'} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo="Verba disponível" valor={brl(c.verba_disponivel)} para={`/verbas/carteira?q=${encodeURIComponent(c.nome_fantasia)}`} comparacao={plural(verbasComSaldo, 'verba com saldo', 'verbas com saldo')} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo="ROI líquido das ações do ano" valor={roiLiq === null ? 'n/d' : pct(roiLiq, 0, true)} destaque={roiLiq !== null}
          comparacao={roiIng === null ? 'nenhuma ação com ROI fechado em 2026' : <>ingênuo <span className="num">{pct(roiIng, 0, true)}</span> · {plural(roiAno.length, 'ação', 'ações')}</>} />
        <KpiCard contexto={CONTEXTO_CLIENTE} rotulo="Atingimento da campanha" valor={camp ? pct(Number(camp.realizado_litros) / Number(camp.meta_litros)) : 'n/d'} para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}
          comparacao={camp ? <>Q4 Volume Premium · projeção <span className="num">{pct(Number(camp.projecao_litros) / Number(camp.meta_litros))}</span></> : undefined} />
      </GradeKpis>

      {(
        <>
          <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Cartao rotulo="Segmento">
              <CabecalhoCartao titulo={!c.piso_proximo ? `MM3 de ${litros(c.mm3)} no topo da régua`
                : s && v ? `Precisa comprar ${litros(s.necessarioNov)} em novembro para subir para ${nomeSegmento(c.proximo_segmento)}`
                  : `Média de 3 meses a ${litros(c.faltam_mm3)} do piso ${nomeSegmento(c.proximo_segmento)}`}
                dica={explicar(c.piso_proximo ? 'Faltam para subir' : 'Segmento no topo', CONTEXTO_CLIENTE)}
                sub={c.piso_proximo
                  ? `Média de 3 meses (MM3) de ${litros(c.mm3)}; o piso ${nomeSegmento(c.proximo_segmento)} é ${litros(c.piso_proximo)} · status: ${c.status_segmento}`
                  : `Status: ${c.status_segmento}`} />
              {c.piso_proximo && (
                <div className="mt-6">
                  <VerComoTabela tabela={<TabelaSimples contexto={CONTEXTO_CLIENTE} cabecalho={['Medida', 'Litros por mês']} linhas={[
                    ['MM3 do cliente', litros(c.mm3)],
                    ...(PISOS[c.segmento] + 1 > 1 ? [[`Piso ${nomeSegmento(c.segmento)}`, litros(PISOS[c.segmento] + 1)]] : []),
                    [`Piso ${nomeSegmento(c.proximo_segmento)}`, litros(c.piso_proximo)],
                  ]} />}>
                    <Dica texto={explicar('Régua do segmento', CONTEXTO)}><div><BarraComMarcos valor={Number(c.mm3)} maximo={Number(c.piso_proximo) * 1.15} rotulo={`MM3 ${litros(c.mm3)}; piso ${nomeSegmento(c.proximo_segmento)} ${litros(c.piso_proximo)}`}
                      marcos={[{ valor: PISOS[c.segmento] + 1, rotulo: `${nomeSegmento(c.segmento)} ${inteiroBR(PISOS[c.segmento] + 1)}` }, { valor: Number(c.piso_proximo), rotulo: `${nomeSegmento(c.proximo_segmento)} ${inteiroBR(c.piso_proximo)}` }].filter((m) => m.valor > 1)} /></div></Dica>
                  </VerComoTabela>
                </div>
              )}
              {s && v && (
                <Dica texto={explicar('Ritmo de novembro', CONTEXTO_CLIENTE)}><p className="mt-4 text-[14px]">Já comprou <span className="num">{litros(v.novParcial)}</span> em novembro. No ritmo atual, o mês fecha em <b className="num">{litros(s.ritmoNov)}</b>{s.faltamNoRitmo > 0 ? <>, e faltam <b className="num">{litros(s.faltamNoRitmo)}</b> para o {nomeSegmento(c.proximo_segmento)}.</> : ', e o ritmo basta para subir.'}</p></Dica>
              )}
              <div className="mt-4">
                <ComoCalculamos>
                  {v && s && <><p>MM3 = ({inteiroBR(v.ago)} + {inteiroBR(v.set)} + {inteiroBR(v.out)}) ÷ 3 = {litros(s.mm3)} → {nomeSegmento(c.segmento)}</p>
                    <p>Para {nomeSegmento(c.proximo_segmento)} no próximo fechamento: {inteiroBR(v.set)} + {inteiroBR(v.out)} + X &gt; {inteiroBR(3 * PISOS[c.proximo_segmento ?? ''])} → X ≥ {litros(s.necessarioNov)}</p></>}
                  {pol && <p>Desconto hoje: base {pct(pol.desconto_base, 1)} + extras {pct(pol.desconto_extras, 1)} = {pct(pol.desconto_total, 1)} (teto 9%)</p>}
                  {pol && <p>Preço líquido de referência: R$ 18,00 × (1 − {pct(pol.desconto_total, 1)}) = {brlCentavos(precoHoje)}/L{veMargem && <> · margem {pct((precoHoje - CUSTO_REF) / precoHoje, 1)}</>}</p>}
                  {descProx !== null && precoProx !== null && <p>No {nomeSegmento(c.proximo_segmento)} com os mesmos extras: {pct(descProx, 1)} → {brlCentavos(precoProx)}/L{veMargem && <> · margem {pct((precoProx - CUSTO_REF) / precoProx, 1)}</>} · prazo {PRAZO[c.segmento]} → {PRAZO[c.proximo_segmento ?? '']} dias</p>}
                  <p>{veMargem ? 'Lista R$ 18,00/L e custo R$ 11,00/L' : 'Lista R$ 18,00/L'}: preço de lista e custo de referência usados nos exemplos desta demonstração.</p>
                </ComoCalculamos>
              </div>
            </Cartao>
            <Cartao rotulo="Próxima melhor ação">
              <CabecalhoCartao titulo="Próxima melhor ação" contexto={CONTEXTO_CLIENTE} sub="Pelas regras do Copiloto, ordenadas pelo valor em jogo" />
              <ProximaMelhorAcao clienteId={c.id} codigo={c.codigo} />
              <h3 className="mb-2 mt-6 text-[14px]"><Termo contexto={CONTEXTO_CLIENTE}>Ações abertas</Termo></h3>
              {abertas.length === 0 ? <p className="text-[13px] text-tinta-2">Nenhum em aberto.</p> : (
                <ul className="flex flex-col gap-2 text-[14px]">
                  {abertas.map((a) => <li key={a.codigo} className="flex items-center gap-2"><Link to={`/verbas/acoes/${a.codigo}`} className="num font-semibold underline underline-offset-[3px] hover:text-acento">{a.codigo}</Link>{a.tipo_nome}<span className="ml-auto"><StatusBadge tom={STATUS_ACAO[a.status]?.tom ?? 'neutro'} contexto="acoes">{STATUS_ACAO[a.status]?.rotulo}</StatusBadge></span></li>)}
                </ul>
              )}
            </Cartao>
          </section>
          <Cartao rotulo="Litros por mês">
            <CabecalhoCartao titulo="Litros por mês, últimos 24 meses" contexto={CONTEXTO_CLIENTE} sub="Novembro/2026 parcial, até o dia 8"
              acao={<button type="button" className="link-acento" aria-pressed={comoTabela} onClick={() => setComoTabela((x) => !x)}>{comoTabela ? 'Ver como gráfico' : 'Ver como tabela'}</button>} />
            {comoTabela ? (
              <div className="max-h-[320px] overflow-y-auto">
                <TabelaSimples contexto={CONTEXTO_CLIENTE} cabecalho={['Mês', 'Litros']} linhas={f.meses.map((m) => [mesAno(m.mes), inteiroBR(m.litros)])} />
              </div>
            ) : (
              <div className="h-[220px]" role="img" aria-label="Gráfico de litros por mês">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={f.meses.map((m) => ({ ...m, rotulo: mesAno(m.mes) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#F0ECE6" />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 11, fill: '#736D66' }} tickLine={false} axisLine={{ stroke: '#E8E3DC' }} interval={2} />
                    <YAxis tick={{ fontSize: 11, fill: '#736D66' }} tickLine={false} axisLine={false} tickFormatter={(x: number) => inteiroBR(x)} width={56} />
                    <Tooltip formatter={(x: number) => [litros(x), 'Litros']} cursor={{ fill: 'rgba(29,27,25,0.04)' }} />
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
