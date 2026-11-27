/**
 * Painel de alavancas do cenário (ficha 1.1): Campanha (A1, A2, A3, A6), Política (A4) e Ações planejadas (A5).
 * Cada controle mostra o valor do plano atual como marca fixa e não deixa passar valor fora do limite.
 */
import { useState, type ReactNode } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { Botao, cx, nomeSegmento } from '@/componentes/base'
import { Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { brl, data } from '@/lib/formato'
import { LOCALE, tr } from '@/lib/idioma'
import { HOJE, fimDoMes, inicioDoMes } from '@/lib/datas'
import { SEGMENTOS, useCampanhasOpcoes, useOpcoesAcao, type AcaoPlanejada, type Alavancas, type Segmento } from '@/dados/simulador'
import { PADRAO_DESC, PADRAO_MULT } from './comum'

const fmt = (v: number, casas: number) => v.toLocaleString(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas })

/** Ordem obrigatória Copper ≤ Bronze ≤ Silver ≤ Gold ≤ Platinum; devolve a mensagem do primeiro problema. */
export function erroDeOrdem(a: Alavancas): string | null {
  for (const [campo, nome] of [['multiplicadores', tr('multiplicador', 'multiplier')], ['descontos', tr('desconto base', 'base discount')]] as const) {
    const padrao = campo === 'multiplicadores' ? PADRAO_MULT : PADRAO_DESC
    for (let i = 1; i < SEGMENTOS.length; i += 1) {
      const s = SEGMENTOS[i]; const ant = SEGMENTOS[i - 1]
      const v = a[campo]?.[s] ?? padrao[s]; const va = a[campo]?.[ant] ?? padrao[ant]
      if (v < va) return tr(`O ${nome} do ${nomeSegmento(s)} não pode ficar abaixo do ${nomeSegmento(ant)}`, `The ${nomeSegmento(s)} ${nome} cannot be below ${nomeSegmento(ant)}`)
    }
  }
  return null
}

function Grupo({ titulo, resumo, children, aberto = true }: { titulo: string; resumo?: string; children: ReactNode; aberto?: boolean }) {
  const [abrir, setAbrir] = useState(aberto)
  return (
    <section className="border-b border-linha pb-4 last:border-b-0">
      <button type="button" aria-expanded={abrir} onClick={() => setAbrir((v) => !v)} className="flex w-full items-center justify-between gap-2 py-2 text-left">
        <span className="text-[15px] font-semibold"><Termo contexto="programa-alavancas">{titulo}</Termo></span>
        <span className="flex items-center gap-2 text-[12px] text-tinta-3">{resumo}<ChevronDown aria-hidden className={cx('h-4 w-4 transition-transform', !abrir && '-rotate-90')} /></span>
      </button>
      {abrir && <div className="mt-2 flex flex-col gap-4">{children}</div>}
    </section>
  )
}

function Deslizador({ id, rotulo, valor, min, max, passo, plano, formatar, aoMudar, travado, ajuda }: {
  id: string; rotulo: string; valor: number; min: number; max: number; passo: number; plano: number
  formatar: (v: number) => string; aoMudar: (v: number) => void; travado: boolean; ajuda?: string
}) {
  const posPlano = ((plano - min) / (max - min)) * 100
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{rotulo}</Termo></label>
        <span className={cx('num text-[14px] font-semibold', valor !== plano && 'text-acento-forte')}>{formatar(valor)}</span>
      </div>
      <div className="relative mt-1">
        <input id={id} type="range" min={min} max={max} step={passo} value={valor} disabled={travado}
          onChange={(e) => aoMudar(Number(e.target.value))} className="block h-6 w-full cursor-pointer accent-[var(--c-acento)] disabled:cursor-default disabled:opacity-60" />
        <span aria-hidden className="pointer-events-none absolute -bottom-2 h-2 w-px bg-tinta-3" style={{ left: `${posPlano}%` }} />
      </div>
      <div className="num mt-2 flex justify-between text-[11px] text-tinta-3">
        <span>{formatar(min)}</span><Termo dica={explicar('Plano', 'programa-alavancas')}>{tr('Plano', 'Plan')}: {formatar(plano)}</Termo><span>{formatar(max)}</span>
      </div>
      {ajuda && <p className="mt-1 text-[12px] text-tinta-3">{ajuda}</p>}
    </div>
  )
}

function GradeSegmentos({ rotulo, valores, plano, min, max, passo, formatar, aoMudar, travado, sufixo }: {
  rotulo: string; valores: Partial<Record<Segmento, number>> | undefined; plano: Record<Segmento, number>; min: number; max: number
  passo: number; formatar: (v: number) => string; aoMudar: (s: Segmento, v: number) => void; travado: boolean; sufixo: string
}) {
  return (
    <fieldset>
      <legend className="text-[13px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{rotulo}</Termo></legend>
      <div className="mt-1 grid grid-cols-5 gap-1.5">
        {SEGMENTOS.map((s) => {
          const v = valores?.[s] ?? plano[s]
          return (
            <label key={s} className="flex flex-col gap-0.5 text-center">
              <span className="text-[11px] font-semibold text-tinta-3">{nomeSegmento(s)}</span>
              <span className={cx('flex items-center rounded-sm bg-superficie px-1 shadow-[inset_0_0_0_1px_var(--c-borda-campo)] focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-acento', v !== plano[s] && 'shadow-[inset_0_0_0_1px_var(--c-acento)]')}>
                <input type="number" min={min} max={max} step={passo} value={Number(formatar(v).replace(',', '.'))} disabled={travado}
                  aria-label={`${rotulo} ${nomeSegmento(s)}`}
                  onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) aoMudar(s, n) }}
                  className="num h-8 w-full min-w-0 bg-transparent text-right text-[13px] outline-none" />
                <span className="text-[11px] text-tinta-3">{sufixo}</span>
              </span>
              <span className="num text-[10px] text-tinta-3">{tr('plano', 'plan')} {formatar(plano[s])}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Máximo de meses civis de uma ação L1 nova (regra do ROI mensal). */
const MESES_ACAO_MAXIMO = 2

/** Ação nova ocupa meses civis cheios: começa no dia 1 do próximo mês e termina no último dia. */
const ACAO_VAZIA = (): AcaoPlanejada => {
  const inicio = inicioDoMes(HOJE, 1)
  return { cliente: '', tipo: 'COOP', familia: '', valor: 30000, inicio, fim: fimDoMes(inicio) }
}

/** Meses civis tocados entre dois inícios de mês (aaaa-mm-01), contando os dois. */
function mesesEntre(inicio: string, fim: string): number {
  return (Number(fim.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 + Number(fim.slice(5, 7)) - Number(inicio.slice(5, 7)) + 1
}

function NovaAcao({ aoAdicionar }: { aoAdicionar: (a: AcaoPlanejada) => void }) {
  const opcoes = useOpcoesAcao()
  const [a, setA] = useState<AcaoPlanejada>(ACAO_VAZIA)
  const [erro, setErro] = useState<string | null>(null)
  if (opcoes.isLoading) return <p className="text-[13px] text-tinta-3">{tr('Carregando clientes e linhas', 'Loading customers and product lines')}</p>
  if (opcoes.error || !opcoes.data) return <p className="text-[13px] text-critico">{tr('Não conseguimos carregar clientes e linhas.', 'We could not load customers and product lines.')}</p>
  const campo = 'h-9 w-full rounded-sm bg-superficie px-2 text-[13px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]'
  function adicionar() {
    if (!a.cliente || !a.familia) { setErro(tr('Escolha o cliente e a linha de produto.', 'Choose the customer and the product line.')); return }
    if (!(a.valor >= 100)) { setErro(tr('Informe um valor de pelo menos R$ 100.', 'Enter an amount of at least R$ 100.')); return }
    if (a.fim < a.inicio) { setErro(tr('O mês final precisa ser igual ou depois do mês inicial.', 'The end month must be the same as or after the start month.')); return }
    if (mesesEntre(a.inicio, inicioDoMes(a.fim)) > MESES_ACAO_MAXIMO) {
      setErro(tr(`A ação ocupa no máximo ${MESES_ACAO_MAXIMO} meses civis cheios.`, `An action can span at most ${MESES_ACAO_MAXIMO} full calendar months.`)); return
    }
    setErro(null); aoAdicionar(a); setA(ACAO_VAZIA())
  }
  return (
    <div className="flex flex-col gap-2 rounded-md bg-superficie-2 p-3">
      <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Cliente', 'Customer')}</Termo>
        <select className={campo} value={a.cliente} onChange={(e) => setA({ ...a, cliente: e.target.value })}>
          <option value="">{tr('Escolha o cliente', 'Choose the customer')}</option>
          {opcoes.data.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.nome_fantasia} · {c.codigo}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Tipo', 'Type')}</Termo>
          <select className={campo} value={a.tipo} onChange={(e) => setA({ ...a, tipo: e.target.value })}>
            {opcoes.data.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        </label>
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Valor (R$)', 'Amount (R$)')}</Termo>
          <input type="number" min={100} step={1000} className={cx(campo, 'num text-right')} value={a.valor} onChange={(e) => setA({ ...a, valor: Number(e.target.value) })} />
        </label>
      </div>
      <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Linha de produto', 'Product line')}</Termo>
        <select className={campo} value={a.familia} onChange={(e) => setA({ ...a, familia: e.target.value })}>
          <option value="">{tr('Escolha a linha', 'Choose the line')}</option>
          {opcoes.data.familias.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Mês inicial', 'Start month')}</Termo><input type="month" className={campo} value={a.inicio.slice(0, 7)}
          onChange={(e) => e.target.value && setA({ ...a, inicio: `${e.target.value}-01` })} /></label>
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Mês final', 'End month')}</Termo><input type="month" className={campo} value={a.fim.slice(0, 7)}
          onChange={(e) => e.target.value && setA({ ...a, fim: fimDoMes(`${e.target.value}-01`) })} /></label>
      </div>
      <p className="text-[12px] text-tinta-3">{tr('A ação ocupa meses civis cheios (1 ou 2), do dia 1 ao último dia do mês, e só pode haver uma ação com ROI medido por cliente, linha e mês.', 'An action spans full calendar months (1 or 2), from day 1 to the last day of the month, and there can be only one action with measured ROI per customer, line and month.')}</p>
      {erro && <p role="alert" className="text-[12px] font-medium text-critico">{erro}</p>}
      <Botao icone={<Plus aria-hidden className="h-4 w-4" />} onClick={adicionar}>{tr('Adicionar ação', 'Add action')}</Botao>
    </div>
  )
}

export function PainelAlavancas({ alavancas, aoMudar, travado, erro }: {
  alavancas: Alavancas; aoMudar: (a: Alavancas) => void; travado: boolean; erro: string | null
}) {
  const campanhas = useCampanhasOpcoes()
  const [adicionando, setAdicionando] = useState(false)
  const acoes = alavancas.acoes ?? []
  const campanhaSel = campanhas.data?.find((c) => c.codigo === alavancas.campanha)
  const pontos = alavancas.pontos_meta ?? 0
  const taxa = alavancas.taxa_base ?? 0.03
  const reacao = alavancas.reacao ?? 0
  const set = (parcial: Partial<Alavancas>) => aoMudar({ ...alavancas, ...parcial })

  return (
    <div className="flex flex-col gap-2">
      {travado && <p className="rounded-sm bg-superficie-2 px-3 py-2 text-[13px] font-medium text-tinta-2">{tr('Somente leitura', 'Read-only')}</p>}
      {erro && <p role="alert" className="rounded-sm bg-critico-bg px-3 py-2 text-[13px] font-medium text-critico">{erro}</p>}
      <Grupo titulo={tr('Campanha', 'Campaign')} resumo={campanhaSel ? (campanhaSel.status === 'ativa' ? tr('ativa', 'active') : tr('apurada', 'measured')) : undefined}>
        <label className="text-[13px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">{tr('Campanha do cenário', 'Scenario campaign')}</Termo>
          <select className="mt-1 h-9 w-full rounded-sm bg-superficie px-2 text-[13px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" disabled={travado}
            value={alavancas.campanha ?? ''} onChange={(e) => set({ campanha: e.target.value })}>
            {(campanhas.data ?? []).map((c) => <option key={c.codigo} value={c.codigo}>{c.nome} ({c.status === 'ativa' ? tr('ativa', 'active') : tr(`apurada, até ${data(c.fim)}`, `measured, through ${data(c.fim)}`)})</option>)}
          </select>
        </label>
        <Deslizador id="a1" rotulo={tr('Faixa de meta (pontos sobre o mesmo tri do ano anterior)', 'Target band (points over the same quarter last year)')} valor={pontos} min={-10} max={15} passo={1} plano={0}
          formatar={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} pts`} aoMudar={(v) => set({ pontos_meta: v })} travado={travado} />
        <Deslizador id="a2" rotulo={tr('Taxa base da campanha', 'Campaign base rate')} valor={taxa} min={0.01} max={0.05} passo={0.0025} plano={0.03}
          formatar={(v) => `${fmt(v * 100, 2)}%`} aoMudar={(v) => set({ taxa_base: v === 0.03 ? null : v })} travado={travado} />
        <GradeSegmentos rotulo={tr('Multiplicador do rebate', 'Rebate multiplier')} valores={alavancas.multiplicadores} plano={PADRAO_MULT} min={0.4} max={1.6} passo={0.1}
          formatar={(v) => tr(v.toFixed(1).replace('.', ','), v.toFixed(1))} sufixo="x" travado={travado}
          aoMudar={(s, v) => set({ multiplicadores: { ...alavancas.multiplicadores, [s]: Math.min(1.6, Math.max(0.4, Math.round(v * 10) / 10)) } })} />
        <Deslizador id="a6" rotulo={tr('Reação de volume dos que perdem a meta', 'Volume response of those who miss the target')} valor={reacao} min={0} max={1} passo={0.1} plano={0}
          formatar={(v) => `${Math.round(v * 100)}%`} aoMudar={(v) => set({ reacao: v })} travado={travado}
          ajuda={tr('Controle declarado: diz quantos aceleram até a nova meta. Sem ele o volume fica parado.', 'Declared control: sets how many speed up to the new target. Without it, volume stays flat.')} />
      </Grupo>
      <Grupo titulo={tr('Política', 'Policy')} resumo={tr('desconto base por segmento', 'base discount by tier')}>
        <GradeSegmentos rotulo={tr('Desconto base', 'Base discount')} valores={alavancas.descontos ? Object.fromEntries(Object.entries(alavancas.descontos).map(([k, v]) => [k, (v ?? 0) * 100])) : undefined}
          plano={Object.fromEntries(SEGMENTOS.map((s) => [s, PADRAO_DESC[s] * 100])) as Record<Segmento, number>} min={0} max={7} passo={0.5}
          formatar={(v) => tr(v.toFixed(1).replace('.', ','), v.toFixed(1))} sufixo="%" travado={travado}
          aoMudar={(s, v) => set({ descontos: { ...alavancas.descontos, [s]: Math.min(7, Math.max(0, Math.round(v * 2) / 2)) / 100 } })} />
        <p className="text-[12px] text-tinta-3">{tr('O teto de 9% do desconto total continua valendo.', 'The 9% cap on total discount still applies.')}</p>
      </Grupo>
      <Grupo titulo={tr('Ações planejadas', 'Planned actions')} resumo={acoes.length === 0 ? tr('nenhuma', 'none') : tr(`${acoes.length} de 20`, `${acoes.length} of 20`)}>
        {acoes.length === 0 && <p className="text-[13px] text-tinta-3">{tr('Nenhuma ação planejada. Adicione até 20 para ver o ROI previsto da carteira.', 'No planned actions. Add up to 20 to see the forecast portfolio ROI.')}</p>}
        <ul className="flex flex-col gap-1.5">
          {acoes.map((a, i) => (
            <li key={`${a.cliente}-${a.familia}-${a.valor}-${i}`} className="flex items-start justify-between gap-2 rounded-sm bg-superficie-2 px-3 py-2 text-[13px]">
              <span className="min-w-0"><b className="num">{a.cliente}</b> · {a.tipo} · <span className="num">{brl(a.valor)}</span><span className="block truncate text-[12px] text-tinta-3">{a.familia} · {data(a.inicio)} {tr('a', 'to')} {data(a.fim)}</span></span>
              {!travado && <button type="button" aria-label={tr(`Remover ação ${i + 1}`, `Remove action ${i + 1}`)} className="rounded-sm p-1 text-tinta-2 hover:bg-superficie" onClick={() => set({ acoes: acoes.filter((_, j) => j !== i) })}><Trash2 aria-hidden className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        {!travado && acoes.length < 20 && (adicionando
          ? <NovaAcao aoAdicionar={(a) => { set({ acoes: [...acoes, a] }); setAdicionando(false) }} />
          : <Botao icone={<Plus aria-hidden className="h-4 w-4" />} onClick={() => setAdicionando(true)}>{tr('Adicionar ação', 'Add action')}</Botao>)}
      </Grupo>
    </div>
  )
}
