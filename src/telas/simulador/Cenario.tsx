/** Simulador · Cenário: "Se eu mudar esta alavanca, quanto muda o investimento, a receita líquida e o retorno, e quem é afetado?" */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Copy, GitCompare, Save, Share2 } from 'lucide-react'
import {
  Botao, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, ComoCalculamos, Erro, EstadoVazio, KpiCard, Nota, StatusBadge,
} from '@/componentes/base'
import {
  SEGMENTOS, useCenarios, useCompartilharCenario, useDuplicarCenario, useSalvarCenario, useSimulacao, type Alavancas, type CenarioLinha, type ResultadoSim,
} from '@/dados/simulador'
import { CAMPANHA_ATIVA } from '@/lib/datas'
import { brl, brlCentavos, brlCheio, data, inteiroBR, pct } from '@/lib/formato'
import { NOME_PAPEL } from '@/lib/perfis'
import { mensagemDeErro } from '@/lib/supabase'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'
import { BlocoAcoes, BlocoCampanha, BlocoPolitica, trimestreDe } from './Blocos'
import { ChipsAlavancas, Delta, PADRAO_MULT, PonteDiferencas, brlAbs, chipsAlavancas, criaCenario, type DegrauPonte } from './comum'
import { PainelAlavancas, erroDeOrdem } from './PainelAlavancas'

const ESPERA_MS = 300

function useAtrasado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor)
  useEffect(() => { const t = setTimeout(() => setV(valor), ms); return () => clearTimeout(t) }, [valor, ms])
  return v
}

/** Alavancas salvas → estado editável (só o que sai do plano; o banco completa o resto). */
function alavancasIniciais(c: CenarioLinha | undefined): Alavancas {
  if (!c) return { campanha: CAMPANHA_ATIVA }
  const a = c.alavancas
  return { campanha: a.campanha, pontos_meta: a.pontos_meta, taxa_base: a.taxa_base, reacao: a.reacao,
    multiplicadores: a.multiplicadores, descontos: a.descontos, acoes: a.acoes }
}

/** O cenário mexe em alguma alavanca de campanha (A1, A2, A3 ou A6)? */
function campanhaMexida(r: ResultadoSim): boolean {
  const a = r.alavancas
  if (!a) return false
  return a.pontos_meta !== 0 || (a.taxa_base !== null && Number(a.taxa_base) !== r.campanha.taxa_base) || a.reacao > 0
    || SEGMENTOS.some((s) => Number(a.multiplicadores[s]) !== PADRAO_MULT[s])
}

function tituloPonte(r: ResultadoSim): string {
  const drl = r.cenario.receita_liquida - r.base.receita_liquida
  const c = r.campanha
  const pontos = r.alavancas?.pontos_meta ?? 0
  if (Math.abs(drl) < 0.5) {
    const fora = r.fora_cascata.rebate
    if (Math.abs(fora) >= 0.5) {
      return tr(`O cenário não muda jan a out; ${c.nome} ${fora < 0 ? 'economizaria' : 'custaria'} ${brlAbs(fora)} de rebate projetado`,
        `The scenario does not change Jan to Oct; ${c.nome} would ${fora < 0 ? 'save' : 'cost'} ${brlAbs(fora)} in projected rebate`)
    }
    if (r.carteira) return tr(`As ações planejadas (${brl(r.carteira.valor)}) começam depois de out e ficam fora da cascata`, `The planned actions (${brl(r.carteira.valor)}) start after Oct and stay out of the waterfall`)
    return tr('Mude uma alavanca à esquerda para ver o efeito.', 'Change a lever on the left to see the effect.')
  }
  const verbo = drl > 0 ? tr('economizaria', 'would save') : tr('custaria', 'would cost')
  if (c.na_cascata && Math.abs(c.delta) >= 0.5 && Math.abs(r.politica.delta) < 0.5) {
    const n = Math.abs(pontos)
    const alav = pontos !== 0
      ? tr(`Meta ${n} ${n === 1 ? 'ponto' : 'pontos'} ${pontos > 0 ? 'acima' : 'abaixo'}`, `A target ${n} ${n === 1 ? 'point' : 'points'} ${pontos > 0 ? 'higher' : 'lower'}`)
      : tr('O cenário', 'The scenario')
    const premios = c.bate_novo < c.bate
      ? tr(`tiraria ${inteiroBR(c.bate - c.bate_novo)} dos ${inteiroBR(c.bate)} clientes premiados`, `would remove ${inteiroBR(c.bate - c.bate_novo)} of the ${inteiroBR(c.bate)} rewarded customers`)
      : c.bate_novo > c.bate
        ? tr(`premiaria ${inteiroBR(c.bate_novo - c.bate)} clientes a mais`, `would reward ${inteiroBR(c.bate_novo - c.bate)} more customers`)
        : tr('manteria os mesmos premiados', 'would keep the same rewarded customers')
    return tr(`${alav} ${premios} ${trimestreDe(c.nome)} e ${verbo} ${brlAbs(drl)}`, `${alav} ${premios} ${trimestreDe(c.nome)} and ${verbo} ${brlAbs(drl)}`)
  }
  return tr(`O cenário ${drl > 0 ? 'aumenta' : 'reduz'} a receita líquida de jan a out em ${brlAbs(drl)}`, `The scenario ${drl > 0 ? 'raises' : 'lowers'} Jan to Oct net revenue by ${brlAbs(drl)}`)
}

function Kpis({ r }: { r: ResultadoSim }) {
  const b = r.base; const c = r.cenario; const cart = r.carteira
  return (
    // 2 por linha ao lado do painel de alavancas: rótulo, valor e rodapé cabem numa linha cada
    <section aria-label={tr('Indicadores principais', 'Key metrics')} className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-4">
      <KpiCard contexto="programa-simulador" rotulo={tr('Investimento comercial', 'Trade investment')} valor={brl(c.investimento)}
        comparacao={tr(`${pct(c.pct_orcamento, 1)} do orçamento · plano ${brl(b.investimento)}`, `${pct(c.pct_orcamento, 1)} of budget · plan ${brl(b.investimento)}`)}>
        <Delta valor={c.investimento - b.investimento} sentido="menor_melhor" zero={tr('igual ao plano', 'same as plan')} />
      </KpiCard>
      <KpiCard contexto="programa-simulador" rotulo={tr('Receita líquida', 'Net revenue')} valor={brl(c.receita_liquida)} comparacao={tr(`Plano ${brl(b.receita_liquida)}`, `Plan ${brl(b.receita_liquida)}`)}>
        <Delta valor={c.receita_liquida - b.receita_liquida} sentido="maior_melhor" zero={tr('igual ao plano', 'same as plan')} />
      </KpiCard>
      <KpiCard contexto="programa-simulador" rotulo={tr('Trade sobre receita líquida', 'Trade as % of net revenue')} valor={pct(c.trade_rl, 2)} comparacao={tr(`Plano ${pct(b.trade_rl, 2)}`, `Plan ${pct(b.trade_rl, 2)}`)}>
        <Delta valor={c.trade_rl - b.trade_rl} formato="pp" sentido="menor_melhor" zero={tr('igual ao plano', 'same as plan')} />
      </KpiCard>
      <KpiCard contexto="programa-simulador" rotulo={tr('ROI líquido previsto das ações', 'Forecast Net ROI of actions')} valor={cart ? pct(cart.p50, 1, true) : tr('n/d', 'n/a')}
        comparacao={cart ? tr(`P10 ${pct(cart.p10, 1, true)} a P90 ${pct(cart.p90, 1, true)} · ingênuo ${pct(cart.ingenuo, 1, true)}`, `P10 ${pct(cart.p10, 1, true)} to P90 ${pct(cart.p90, 1, true)} · naive ${pct(cart.ingenuo, 1, true)}`)
          : tr('Sem ações planejadas', 'No planned actions')} />
    </section>
  )
}

function Corpo({ registro }: { registro: CenarioLinha | undefined }) {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const local = useLocation()
  const salvar = useSalvarCenario()
  const duplicar = useDuplicarCenario()
  const compartilhar = useCompartilharCenario()
  const [nome, setNome] = useState(registro?.nome ?? tr('Novo cenário', 'New scenario'))
  const [alavancas, setAlavancas] = useState<Alavancas>(() => alavancasIniciais(registro))
  // o aviso de "salvo" do cenário novo chega pelo estado da navegação (a tela é remontada com o código novo)
  const [aviso, setAviso] = useState<string | null>(() => (local.state as { aviso?: string } | null)?.aviso ?? null)
  const [anuncio, setAnuncio] = useState('')
  const pode = criaCenario(perfil.papel)
  const travado = !pode || (registro !== undefined && !registro.meu)
  const erroOrdem = erroDeOrdem(alavancas)
  const valido = useAtrasado(erroOrdem ? null : alavancas, ESPERA_MS)
  const [ultimoValido, setUltimoValido] = useState<Alavancas>(alavancas)
  useEffect(() => { if (valido) setUltimoValido(valido) }, [valido])
  const sim = useSimulacao(ultimoValido)
  // durante a espera (debounce) as alavancas da tela ainda não viraram cálculo: a tela mostra que está recalculando
  const pendente = !erroOrdem && JSON.stringify(alavancas) !== JSON.stringify(ultimoValido)
  const recalculando = pendente || sim.isFetching
  const [ultimo, setUltimo] = useState<ResultadoSim | null>(null)
  useEffect(() => { if (sim.data && !sim.isPlaceholderData) setUltimo(sim.data) }, [sim.data, sim.isPlaceholderData])
  const anterior = useRef<number | null>(null)
  useEffect(() => {
    if (!ultimo) return
    const inv = ultimo.cenario.investimento
    if (anterior.current !== null && Math.abs(inv - anterior.current) >= 0.5) {
      setAnuncio(tr(`Investimento ${inv < anterior.current ? 'caiu' : 'subiu'} ${brlCheio(Math.abs(inv - anterior.current))}`, `Investment ${inv < anterior.current ? 'fell' : 'rose'} ${brlCheio(Math.abs(inv - anterior.current))}`))
    }
    anterior.current = inv
  }, [ultimo])

  const original = useMemo(() => JSON.stringify(alavancasIniciais(registro)), [registro])
  const sujo = JSON.stringify(alavancas) !== original || nome !== (registro?.nome ?? tr('Novo cenário', 'New scenario'))
  useEffect(() => {
    if (!sujo || travado) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [sujo, travado])

  async function aoSalvar() {
    setAviso(null)
    try {
      // Salvar só fica ativo sem recálculo pendente: o que vai para o banco é o que está na tela
      const r = await salvar.mutateAsync({ id: registro?.id ?? null, nome, alavancas })
      const texto = tr(`Cenário ${r.codigo} salvo.`, `Scenario ${r.codigo} saved.`)
      if (!registro) navegar(`/simulador/${r.codigo}`, { replace: true, state: { aviso: texto } })
      else setAviso(texto)
    } catch (e) { setAviso(mensagemDeErro(e)) }
  }
  async function aoDuplicar() {
    if (!registro) return
    try { const r = await duplicar.mutateAsync(registro.id); navegar(`/simulador/${r.codigo}`) } catch (e) { setAviso(mensagemDeErro(e)) }
  }
  function sair(para: string) {
    if (sujo && !travado && !window.confirm(tr('Descartar as mudanças deste cenário?', 'Discard the changes to this scenario?'))) return
    navegar(para)
  }
  function rolar(id?: string) {
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const r = ultimo
  const status = registro
    ? (registro.desatualizado ? { tom: 'atencao' as const, t: tr('Desatualizado', 'Outdated') }
      : registro.compartilhado ? { tom: 'info' as const, t: tr('Compartilhado', 'Shared') } : { tom: 'ok' as const, t: tr('Salvo', 'Saved') })
    : { tom: 'neutro' as const, t: tr('Rascunho', 'Draft') }
  const degraus: DegrauPonte[] = r ? [
    { nome: tr('Rebate da campanha', 'Campaign rebate'), valor: r.campanha.na_cascata ? -r.campanha.delta : 0, alvo: 'bloco-campanha',
      nota: r.campanha.na_cascata ? r.campanha.nome : Math.abs(r.campanha.delta) >= 0.5
        ? tr(`${brl(r.campanha.delta, { sinal: true })} fora de jan a out`, `${brl(r.campanha.delta, { sinal: true })} outside Jan to Oct`) : r.campanha.nome },
    { nome: tr('Política comercial', 'Commercial policy'), valor: -r.politica.delta, alvo: 'bloco-politica' },
    { nome: tr('Ações planejadas', 'Planned actions'), valor: 0, alvo: 'bloco-acoes',
      nota: r.carteira ? tr(`${brl(r.carteira.valor)} investidos depois de out`, `${brl(r.carteira.valor)} invested after Oct`) : tr('nenhuma', 'none') },
  ] : []

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Simulador', 'Simulator'), para: '/simulador' }, { rotulo: registro?.codigo ?? tr('Novo cenário', 'New scenario') }]} />
      <CabecalhoPagina
        titulo={travado ? nome : (<>
          {/* h1 com texto (título da aba e foco da troca de rota); o campo de nome segue logo depois, editável */}
          <span className="sr-only">{registro ? tr(`Cenário ${registro.codigo} · ${nome}`, `Scenario ${registro.codigo} · ${nome}`) : tr(`Novo cenário · ${nome}`, `New scenario · ${nome}`)}</span>
          <input aria-label={tr('Nome do cenário', 'Scenario name')} value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)}
            className="w-full min-w-[320px] rounded-sm bg-transparent px-1 text-[28px] font-semibold tracking-[-0.028em] outline-none hover:bg-superficie-2 focus:bg-superficie focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
        </>)}
        pergunta={tr('Se eu mudar esta alavanca, quanto muda o investimento, a receita líquida e o retorno, e quem é afetado?', 'If I change this lever, how do investment, net revenue and return change, and who is affected?')}
        extra={<div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-tinta-3">
          <StatusBadge tom={status.tom} contexto="programa-simulador">{status.t}</StatusBadge>
          {travado && <StatusBadge tom="neutro" contexto="programa-simulador">{tr('Somente leitura', 'Read-only')}</StatusBadge>}
          {registro && <span>{registro.codigo} · {registro.autor_nome} ({NOME_PAPEL[registro.papel] ?? registro.papel}) · {tr('atualizado em', 'updated on')} {data(registro.atualizado_em)}</span>}
          {sujo && !travado && <StatusBadge tom="atencao" contexto="programa-simulador">{tr('Mudanças não salvas', 'Unsaved changes')}</StatusBadge>}
        </div>}
        acoes={<>
          <Botao icone={<GitCompare aria-hidden className="h-4 w-4" />} disabled={!registro} onClick={() => registro && sair(`/simulador/comparar?ids=${registro.codigo}`)}>{tr('Comparar com o plano atual', 'Compare with the current plan')}</Botao>
          {pode && registro && <Botao icone={<Copy aria-hidden className="h-4 w-4" />} carregando={duplicar.isPending} onClick={aoDuplicar}>{tr('Duplicar', 'Duplicate')}</Botao>}
          {!travado && registro && <Botao icone={<Share2 aria-hidden className="h-4 w-4" />} carregando={compartilhar.isPending}
            onClick={async () => { try { await compartilhar.mutateAsync({ id: registro.id, compartilhado: !registro.compartilhado }); setAviso(registro.compartilhado ? tr('Cenário deixou de ser compartilhado.', 'Scenario is no longer shared.') : tr('Cenário compartilhado com os perfis do Simulador.', 'Scenario shared with Simulator profiles.')) } catch (e) { setAviso(mensagemDeErro(e)) } }}>
            {registro.compartilhado ? tr('Deixar de compartilhar', 'Stop sharing') : tr('Compartilhar', 'Share')}</Botao>}
          {!travado && <Botao variante="primario" icone={<Save aria-hidden className="h-4 w-4" />} carregando={salvar.isPending} disabled={!!erroOrdem || !nome.trim() || recalculando}
            title={recalculando ? tr('Aguarde o recálculo para salvar o que está na tela', 'Wait for the recalculation to save what is on screen') : undefined} onClick={aoSalvar}>{tr('Salvar', 'Save')}</Botao>}
        </>} />
      {aviso && <p role="status" className="rounded-md bg-superficie-2 px-4 py-3 text-[14px]">{aviso}</p>}
      <p aria-live="polite" className="sr-only">{anuncio}</p>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,30%)_1fr]">
        <aside aria-label={tr('Alavancas do cenário', 'Scenario levers')} className="cartao lg:sticky lg:top-4">
          <PainelAlavancas alavancas={alavancas} aoMudar={setAlavancas} travado={travado} erro={erroOrdem} />
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          {sim.isError && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md bg-critico-bg p-4 text-[14px] text-critico">
              <b>{tr('Não conseguimos calcular este cenário.', 'We could not calculate this scenario.')}</b><span className="text-tinta">{mensagemDeErro(sim.error)}</span>
              <button type="button" className="link-acento" onClick={() => sim.refetch()}>{tr('Tentar de novo', 'Try again')}</button>
            </div>
          )}
          {!r ? (sim.isError ? <EstadoVazio titulo={tr('Sem resultado ainda.', 'No result yet.')} texto={tr('Ajuste as alavancas e tente de novo.', 'Adjust the levers and try again.')} />
            : <Carregando texto={tr('Calculando o cenário com os motores do plano', 'Calculating the scenario with the plan engines')} />) : (
            <div className={recalculando || sim.isError ? 'opacity-70 transition-opacity' : undefined} aria-busy={recalculando} data-recalculando={recalculando || undefined}>
              {(recalculando || sim.isError) && <p className="mb-3 text-[12px] font-medium text-tinta-3">{sim.isError && !recalculando ? tr('Resultado desatualizado: mostra o último cálculo válido.', 'Outdated result: showing the last valid calculation.') : tr('Recalculando', 'Recalculating')}</p>}
              <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-tinta-2"><Termo contexto="programa-simulador">{tr('Alavancas mexidas:', 'Levers changed:')}</Termo><ChipsAlavancas chips={chipsAlavancas(r.alavancas)} /></div>
                <Kpis r={r} />
                <Cartao rotulo={tr('Ponte do plano ao cenário', 'Plan-to-scenario bridge')}>
                  <CabecalhoCartao dica={explicar('Ponte do plano ao cenário', 'programa-simulador')} titulo={tituloPonte(r)} sub={tr(`Receita líquida de ${data(r.periodo.inicio)} a ${data(r.periodo.fim)} · clique num degrau para ir ao bloco`, `Net revenue from ${data(r.periodo.inicio)} to ${data(r.periodo.fim)} · click a step to jump to its block`)} />
                  <PonteDiferencas base={r.base.receita_liquida} cenario={r.cenario.receita_liquida} degraus={degraus} rotulo={tr('Ponte da receita líquida do plano ao cenário', 'Net revenue bridge from plan to scenario')}
                    aoClicar={(d) => rolar(d.alvo)} />
                  {r.campanha.na_cascata && r.campanha.delta < 0 && (r.alavancas?.reacao ?? 0) === 0 && (
                    <Nota>{tr(`Volume parado: se os ${inteiroBR(r.campanha.bate - r.campanha.bate_novo)} clientes que saem acelerarem até a nova meta (reação de 100%), o rebate volta a pelo menos ${brl(r.campanha.rebate)}; a economia real fica entre R$ 0 e ${brlAbs(r.campanha.delta)}.`,
                      `Volume held flat: if the ${inteiroBR(r.campanha.bate - r.campanha.bate_novo)} customers who drop out speed up to the new target (100% response), the rebate goes back to at least ${brl(r.campanha.rebate)}; the real savings land between R$ 0 and ${brlAbs(r.campanha.delta)}.`)}</Nota>
                  )}
                </Cartao>
                <div id="bloco-campanha">{campanhaMexida(r) ? <BlocoCampanha key={`${r.campanha.codigo}-${r.alavancas?.pontos_meta}`} r={r} /> : (
                  <p className="rounded-md bg-superficie-2 px-4 py-3 text-[14px] text-tinta-2">{EN
                    ? <>{r.campanha.nome}: no campaign lever changed; {inteiroBR(r.campanha.bate)} of {inteiroBR(r.campanha.clientes)} customers {r.campanha.status === 'ativa' ? 'are projected to hit' : 'hit'} the target ({brl(r.campanha.rebate)} in{r.campanha.status === 'ativa' ? ' projected' : ''} rebate).</>
                    : <>{r.campanha.nome}: nenhuma alavanca de campanha mexida; {inteiroBR(r.campanha.bate)} de {inteiroBR(r.campanha.clientes)} clientes {r.campanha.status === 'ativa' ? 'projetam bater' : 'bateram'} a meta ({brl(r.campanha.rebate)} de rebate{r.campanha.status === 'ativa' ? ' projetado' : ''}).</>}</p>
                )}</div>
                <div id="bloco-politica">{r.politica.mexida ? <BlocoPolitica r={r} /> : null}</div>
                <div id="bloco-acoes">{r.acoes.length > 0 ? <BlocoAcoes r={r} /> : null}</div>
                <ComoCalculamos>
                  {EN ? <>
                  <p>Scenario result = base (engines with the current parameters) + difference (the same engines with the scenario parameters), on the same data. With no lever changed, the difference is zero.</p>
                  <p>Measured campaign: rebate = base rate × tier multiplier × billing, for customers with net liters ≥ target; new target = target + points ÷ 100 × liters in the same quarter last year. Active campaign: linear projection by calendar days, with billing at the same pace.</p>
                  <p>Base: rebate {brl(r.campanha.rebate)} for {inteiroBR(r.campanha.bate)} customers; scenario: {brl(r.campanha.rebate_novo)} for {inteiroBR(r.campanha.bate_novo)}. Cost per incremental liter {r.campanha.custo_litro === null ? 'n/a' : brlCentavos(r.campanha.custo_litro)} → {r.campanha.custo_litro_novo === null ? 'n/a' : brlCentavos(r.campanha.custo_litro_novo)}; deadweight {pct(r.campanha.deadweight, 1)} → {pct(r.campanha.deadweight_novo, 1)}.</p>
                  <p>Policy: difference = gross revenue × (min(new base + extras, 9%) − current discount), line by line, with each quarter's tier. Margin floor: same math as the net price, on sales from the last closed quarter.</p>
                  <p>Actions: Net ROI forecast by the forecasting engine (P10, P50, P90, chance of loss), measured by month. Baseline: average of the 3 most recent closed months with no action and with sales, within the 6 months before the action, deseasonalized; pull-forward measured in the 2 months after the action ends. A short action gets diluted within the month.</p>
                  <p>Portfolio: the same random draw applies to all actions (they do well or badly together): the range comes out wider, never narrower than the real one.</p>
                  <p>Investment and net revenue count only what falls from {data(r.periodo.inicio)} to {data(r.periodo.fim)}; the active campaign and future actions stay out of the waterfall.</p>
                  <p>Limitations: volume does not respond to price or target, except for the declared response; Co-Op and payment terms by tier, budget by type and price elasticity are out of this version; synthetic data.</p>
                  </> : <>
                  <p>Resultado do cenário = base (motores com os parâmetros atuais) + diferença (os mesmos motores com os parâmetros do cenário), sobre os mesmos dados. Sem alavanca mexida, a diferença é zero.</p>
                  <p>Campanha apurada: rebate = taxa base × multiplicador do segmento × faturamento, para quem tem litros líquidos ≥ meta; meta nova = meta + pontos ÷ 100 × litros do mesmo tri do ano anterior. Campanha ativa: projeção linear pelos dias corridos e faturamento no mesmo ritmo.</p>
                  <p>Base: rebate {brl(r.campanha.rebate)} para {inteiroBR(r.campanha.bate)} clientes; cenário: {brl(r.campanha.rebate_novo)} para {inteiroBR(r.campanha.bate_novo)}. Custo por litro incremental {r.campanha.custo_litro === null ? 'n/d' : brlCentavos(r.campanha.custo_litro)} → {r.campanha.custo_litro_novo === null ? 'n/d' : brlCentavos(r.campanha.custo_litro_novo)}; deadweight {pct(r.campanha.deadweight, 1)} → {pct(r.campanha.deadweight_novo, 1)}.</p>
                  <p>Política: diferença = receita bruta × (mín(base nova + extras, 9%) − desconto atual), linha a linha, com o segmento de cada trimestre. Piso de margem: mesma conta do preço líquido, sobre as vendas do último trimestre fechado.</p>
                  <p>Ações: ROI líquido previsto pelo motor de previsão (P10, P50, P90, chance de prejuízo), medido por mês. Baseline: média dos 3 meses fechados mais recentes sem ação e com venda, dentro dos 6 meses antes da ação, dessazonalizada; antecipação medida nos 2 meses seguintes ao fim da ação. Ação curta fica diluída no mês.</p>
                  <p>Carteira: o mesmo sorteio vale para todas as ações (elas vão bem ou mal juntas): a faixa sai mais larga, nunca mais estreita do que a real.</p>
                  <p>Investimento e receita líquida contam só o que cai de {data(r.periodo.inicio)} a {data(r.periodo.fim)}; campanha ativa e ações futuras ficam fora da cascata.</p>
                  <p>Limitações: o volume não reage ao preço nem à meta, salvo a reação declarada; Co-Op e prazo por segmento, orçamento por tipo e elasticidade de preço ficam fora desta versão; base sintética.</p>
                  </>}
                </ComoCalculamos>
              </div>
            </div>
          )}
        </div>
      </div>
      <div><button type="button" className="link-acento" onClick={() => sair('/simulador')}>{tr('Voltar à lista de cenários', 'Back to the scenario list')}</button></div>
    </>
  )
}

export default function Cenario() {
  const { cenarioId } = useParams()
  const cenarios = useCenarios()
  if (cenarios.error) return <Erro mensagem={(cenarios.error as Error).message} />
  if (!cenarios.data) return <Carregando />
  if (cenarioId === 'novo') return <Corpo key="novo" registro={undefined} />
  const registro = cenarios.data.find((c) => c.codigo === cenarioId)
  if (!registro) {
    return (
      <>
        <Migalhas itens={[{ rotulo: tr('Simulador', 'Simulator'), para: '/simulador' }, { rotulo: cenarioId ?? '' }]} />
        <EstadoVazio titulo={tr('Cenário não encontrado.', 'Scenario not found.')} texto={tr('Ele pode ter sido arquivado ou não estar compartilhado com o seu perfil.', 'It may have been archived or not shared with your profile.')} />
      </>
    )
  }
  return <Corpo key={registro.codigo} registro={registro} />
}
