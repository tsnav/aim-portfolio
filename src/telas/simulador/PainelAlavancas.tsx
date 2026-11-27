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
import { HOJE, fimDoMes, inicioDoMes } from '@/lib/datas'
import { SEGMENTOS, useCampanhasOpcoes, useOpcoesAcao, type AcaoPlanejada, type Alavancas, type Segmento } from '@/dados/simulador'
import { PADRAO_DESC, PADRAO_MULT } from './comum'

const fmt = (v: number, casas: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

/** Ordem obrigatória Copper ≤ Bronze ≤ Silver ≤ Gold ≤ Platinum; devolve a mensagem do primeiro problema. */
export function erroDeOrdem(a: Alavancas): string | null {
  for (const [campo, nome] of [['multiplicadores', 'multiplicador'], ['descontos', 'desconto base']] as const) {
    const padrao = campo === 'multiplicadores' ? PADRAO_MULT : PADRAO_DESC
    for (let i = 1; i < SEGMENTOS.length; i += 1) {
      const s = SEGMENTOS[i]; const ant = SEGMENTOS[i - 1]
      const v = a[campo]?.[s] ?? padrao[s]; const va = a[campo]?.[ant] ?? padrao[ant]
      if (v < va) return `O ${nome} do ${nomeSegmento(s)} não pode ficar abaixo do ${nomeSegmento(ant)}`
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
        <span>{formatar(min)}</span><Termo dica={explicar('Plano', 'programa-alavancas')}>Plano: {formatar(plano)}</Termo><span>{formatar(max)}</span>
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
              <span className="num text-[10px] text-tinta-3">plano {formatar(plano[s])}</span>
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
  if (opcoes.isLoading) return <p className="text-[13px] text-tinta-3">Carregando clientes e linhas</p>
  if (opcoes.error || !opcoes.data) return <p className="text-[13px] text-critico">Não conseguimos carregar clientes e linhas.</p>
  const campo = 'h-9 w-full rounded-sm bg-superficie px-2 text-[13px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]'
  function adicionar() {
    if (!a.cliente || !a.familia) { setErro('Escolha o cliente e a linha de produto.'); return }
    if (!(a.valor >= 100)) { setErro('Informe um valor de pelo menos R$ 100.'); return }
    if (a.fim < a.inicio) { setErro('O mês final precisa ser igual ou depois do mês inicial.'); return }
    if (mesesEntre(a.inicio, inicioDoMes(a.fim)) > MESES_ACAO_MAXIMO) { setErro(`A ação ocupa no máximo ${MESES_ACAO_MAXIMO} meses civis cheios.`); return }
    setErro(null); aoAdicionar(a); setA(ACAO_VAZIA())
  }
  return (
    <div className="flex flex-col gap-2 rounded-md bg-superficie-2 p-3">
      <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Cliente</Termo>
        <select className={campo} value={a.cliente} onChange={(e) => setA({ ...a, cliente: e.target.value })}>
          <option value="">Escolha o cliente</option>
          {opcoes.data.clientes.map((c) => <option key={c.codigo} value={c.codigo}>{c.nome_fantasia} · {c.codigo}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Tipo</Termo>
          <select className={campo} value={a.tipo} onChange={(e) => setA({ ...a, tipo: e.target.value })}>
            {opcoes.data.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          </select>
        </label>
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Valor (R$)</Termo>
          <input type="number" min={100} step={1000} className={cx(campo, 'num text-right')} value={a.valor} onChange={(e) => setA({ ...a, valor: Number(e.target.value) })} />
        </label>
      </div>
      <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Linha de produto</Termo>
        <select className={campo} value={a.familia} onChange={(e) => setA({ ...a, familia: e.target.value })}>
          <option value="">Escolha a linha</option>
          {opcoes.data.familias.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Mês inicial</Termo><input type="month" className={campo} value={a.inicio.slice(0, 7)}
          onChange={(e) => e.target.value && setA({ ...a, inicio: `${e.target.value}-01` })} /></label>
        <label className="text-[12px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Mês final</Termo><input type="month" className={campo} value={a.fim.slice(0, 7)}
          onChange={(e) => e.target.value && setA({ ...a, fim: fimDoMes(`${e.target.value}-01`) })} /></label>
      </div>
      <p className="text-[12px] text-tinta-3">A ação ocupa meses civis cheios (1 ou 2), do dia 1 ao último dia do mês, e só pode haver uma ação com ROI medido por cliente, linha e mês.</p>
      {erro && <p role="alert" className="text-[12px] font-medium text-critico">{erro}</p>}
      <Botao icone={<Plus aria-hidden className="h-4 w-4" />} onClick={adicionar}>Adicionar ação</Botao>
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
      {travado && <p className="rounded-sm bg-superficie-2 px-3 py-2 text-[13px] font-medium text-tinta-2">Somente leitura</p>}
      {erro && <p role="alert" className="rounded-sm bg-critico-bg px-3 py-2 text-[13px] font-medium text-critico">{erro}</p>}
      <Grupo titulo="Campanha" resumo={campanhaSel ? (campanhaSel.status === 'ativa' ? 'ativa' : 'apurada') : undefined}>
        <label className="text-[13px] font-medium text-tinta-2"><Termo contexto="programa-alavancas">Campanha do cenário</Termo>
          <select className="mt-1 h-9 w-full rounded-sm bg-superficie px-2 text-[13px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" disabled={travado}
            value={alavancas.campanha ?? ''} onChange={(e) => set({ campanha: e.target.value })}>
            {(campanhas.data ?? []).map((c) => <option key={c.codigo} value={c.codigo}>{c.nome} ({c.status === 'ativa' ? 'ativa' : `apurada, até ${data(c.fim)}`})</option>)}
          </select>
        </label>
        <Deslizador id="a1" rotulo="Faixa de meta (pontos sobre o mesmo tri do ano anterior)" valor={pontos} min={-10} max={15} passo={1} plano={0}
          formatar={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} pts`} aoMudar={(v) => set({ pontos_meta: v })} travado={travado} />
        <Deslizador id="a2" rotulo="Taxa base da campanha" valor={taxa} min={0.01} max={0.05} passo={0.0025} plano={0.03}
          formatar={(v) => `${fmt(v * 100, 2)}%`} aoMudar={(v) => set({ taxa_base: v === 0.03 ? null : v })} travado={travado} />
        <GradeSegmentos rotulo="Multiplicador do rebate" valores={alavancas.multiplicadores} plano={PADRAO_MULT} min={0.4} max={1.6} passo={0.1}
          formatar={(v) => v.toFixed(1).replace('.', ',')} sufixo="x" travado={travado}
          aoMudar={(s, v) => set({ multiplicadores: { ...alavancas.multiplicadores, [s]: Math.min(1.6, Math.max(0.4, Math.round(v * 10) / 10)) } })} />
        <Deslizador id="a6" rotulo="Reação de volume dos que perdem a meta" valor={reacao} min={0} max={1} passo={0.1} plano={0}
          formatar={(v) => `${Math.round(v * 100)}%`} aoMudar={(v) => set({ reacao: v })} travado={travado}
          ajuda="Controle declarado: diz quantos aceleram até a nova meta. Sem ele o volume fica parado." />
      </Grupo>
      <Grupo titulo="Política" resumo="desconto base por segmento">
        <GradeSegmentos rotulo="Desconto base" valores={alavancas.descontos ? Object.fromEntries(Object.entries(alavancas.descontos).map(([k, v]) => [k, (v ?? 0) * 100])) : undefined}
          plano={Object.fromEntries(SEGMENTOS.map((s) => [s, PADRAO_DESC[s] * 100])) as Record<Segmento, number>} min={0} max={7} passo={0.5}
          formatar={(v) => v.toFixed(1).replace('.', ',')} sufixo="%" travado={travado}
          aoMudar={(s, v) => set({ descontos: { ...alavancas.descontos, [s]: Math.min(7, Math.max(0, Math.round(v * 2) / 2)) / 100 } })} />
        <p className="text-[12px] text-tinta-3">O teto de 9% do desconto total continua valendo.</p>
      </Grupo>
      <Grupo titulo="Ações planejadas" resumo={acoes.length === 0 ? 'nenhuma' : `${acoes.length} de 20`}>
        {acoes.length === 0 && <p className="text-[13px] text-tinta-3">Nenhuma ação planejada. Adicione até 20 para ver o ROI previsto da carteira.</p>}
        <ul className="flex flex-col gap-1.5">
          {acoes.map((a, i) => (
            <li key={`${a.cliente}-${a.familia}-${a.valor}-${i}`} className="flex items-start justify-between gap-2 rounded-sm bg-superficie-2 px-3 py-2 text-[13px]">
              <span className="min-w-0"><b className="num">{a.cliente}</b> · {a.tipo} · <span className="num">{brl(a.valor)}</span><span className="block truncate text-[12px] text-tinta-3">{a.familia} · {data(a.inicio)} a {data(a.fim)}</span></span>
              {!travado && <button type="button" aria-label={`Remover ação ${i + 1}`} className="rounded-sm p-1 text-tinta-2 hover:bg-superficie" onClick={() => set({ acoes: acoes.filter((_, j) => j !== i) })}><Trash2 aria-hidden className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        {!travado && acoes.length < 20 && (adicionando
          ? <NovaAcao aoAdicionar={(a) => { set({ acoes: [...acoes, a] }); setAdicionando(false) }} />
          : <Botao icone={<Plus aria-hidden className="h-4 w-4" />} onClick={() => setAdicionando(true)}>Adicionar ação</Botao>)}
      </Grupo>
    </div>
  )
}
