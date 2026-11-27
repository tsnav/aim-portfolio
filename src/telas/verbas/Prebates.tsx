/**
 * Verbas · Prebates e clawback (6.19): "Quanto adiantei, quanto foi ganho e quanto volta?".
 * P1: a devolução acontece sempre fora do portal; o Controller só marca devolvido, devolvido parcial (com o valor)
 * ou não devolvido (fn_p1_marcar_clawback). Os demais perfis leem a marcação.
 */
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import {
  Abas, BarraComMarcos, Botao, CabecalhoPagina, Cartao, Carregando, ComoCalculamos, Erro, GradeKpis, KpiCard, LinkAcento, Nota, StatusBadge, TabelaSimples,
  VerComoTabela, cx, type Tom,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { explicar } from '@/lib/glossario'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useConsulta, useMutacaoInvalida, type AcaoLinha, type PrebateLinha } from '@/dados/consulta'
import { supabase, exigir } from '@/lib/supabase'
import { brl, data, dataCurta, inteiroBR, litros, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { Migalhas } from '@/shell/Layout'
import { useAviso } from '@/shell/aviso'
import { EN, tr } from '@/lib/idioma'

/** `r`: rótulo no idioma ativo; `chave`: rótulo em português, usado para achar a dica no glossário. */
const ST: Record<string, { r: string; chave: string; tom: Tom }> = {
  ativo: { r: tr('Ativo', 'Active'), chave: 'Ativo', tom: 'info' }, quitado: { r: tr('Quitado', 'Paid off'), chave: 'Quitado', tom: 'ok' },
  clawback_aberto: { r: tr('Aguardando marcação do Controller', 'Awaiting repayment update'), chave: 'Aguardando marcação do Controller', tom: 'critico' },
  devolvido: { r: tr('Devolvido', 'Repaid'), chave: 'Devolvido', tom: 'ok' },
  devolvido_parcial: { r: tr('Devolvido parcial', 'Partially repaid'), chave: 'Devolvido parcial', tom: 'atencao' },
  nao_devolvido: { r: tr('Não devolvido', 'Not repaid'), chave: 'Não devolvido', tom: 'critico' },
}

const CTX = 'campanhas-prebates'
const CTX_PAINEL = 'campanhas-prebate-painel'

type Marcacao = 'devolvido' | 'devolvido_parcial' | 'nao_devolvido'
const MARCACOES: { valor: Marcacao; rotulo: string }[] = [
  { valor: 'devolvido', rotulo: tr('Devolvido (todo o saldo)', 'Repaid (full balance)') },
  { valor: 'devolvido_parcial', rotulo: tr('Devolvido parcial', 'Partially repaid') },
  { valor: 'nao_devolvido', rotulo: tr('Não devolvido', 'Not repaid') },
]

/** Ganho projetado no fim do período e devolução (decisão 5: alerta com projeção abaixo de 100% faltando menos de 2 meses). */
function projetar(p: PrebateLinha) {
  const proj = Number(p.projecao ?? p.atingimento)
  const ganhoHoje = Number(p.adiantado) * Math.min(1, Number(p.atingimento))
  const ganhoProj = Number(p.adiantado) * Math.min(1, proj)
  return { proj, ganhoHoje, ganhoProj, devolucao: Number(p.adiantado) - ganhoProj, risco: proj < 1 && diasEntre(HOJE, p.fim) < 61 }
}

/** Saldo que ainda não voltou: o adiantado − ganho menos o que o Controller marcou como devolvido. */
function emAberto(p: PrebateLinha): number {
  return p.status === 'clawback_aberto' ? Number(p.saldo_devolver) : 0
}

/** Formulário do Controller: marca o que aconteceu fora do portal. */
function MarcarClawback({ p }: { p: PrebateLinha }) {
  const avisar = useAviso()
  const [marcacao, setMarcacao] = useState<Marcacao | null>(null)
  const [valorTexto, setValorTexto] = useState('')
  const [motivo, setMotivo] = useState('')
  // número digitado no formato do idioma: 1.500,50 em português, 1,500.50 em inglês
  const valor = Number(EN ? valorTexto.replace(/,/g, '') : valorTexto.replace(/\./g, '').replace(',', '.')) || 0
  const parcialInvalido = marcacao === 'devolvido_parcial' && (valor <= 0 || valor >= Number(p.saldo_devolver))
  const marcar = useMutacaoInvalida(async () => {
    const { data: r, error } = await supabase.rpc('fn_p1_marcar_clawback', {
      p_codigo: p.codigo, p_marcacao: marcacao, p_valor: marcacao === 'devolvido_parcial' ? valor : null, p_motivo: motivo.trim() || null,
    })
    if (error) throw new Error(error.message)
    return r as string
  }, ['prebates'])
  async function confirmar() {
    try {
      await marcar.mutateAsync(undefined)
      avisar(tr(`${p.codigo} marcado como ${ST[marcacao ?? '']?.r.toLowerCase() ?? marcacao}.`, `${p.codigo} recorded as ${ST[marcacao ?? '']?.r.toLowerCase() ?? marcacao}.`))
    } catch (e) {
      avisar(e instanceof Error ? e.message : tr('Não foi possível marcar.', 'Could not save the repayment status.'), { tom: 'erro' })
    }
  }
  return (
    <fieldset className="flex flex-col gap-3 rounded-md bg-superficie-2 p-4">
      <legend className="sr-only">{tr('Marcar a devolução', 'Record the repayment')}</legend>
      <p className="text-[14px] font-semibold">{tr(`O que aconteceu com os ${brl(p.saldo_devolver)}?`, `What happened to the ${brl(p.saldo_devolver)}?`)}</p>
      <div className="flex flex-col gap-2">
        {MARCACOES.map((m) => (
          <label key={m.valor} className="flex min-h-6 cursor-pointer items-center gap-2 text-[14px]">
            <input type="radio" name={`marcacao-${p.codigo}`} value={m.valor} checked={marcacao === m.valor} onChange={() => setMarcacao(m.valor)} className="h-4 w-4 accent-[#A94A24]" />
            {m.rotulo}
          </label>
        ))}
      </div>
      {marcacao === 'devolvido_parcial' && (
        <label className="flex max-w-xs flex-col gap-1 text-[13px] font-medium">{tr('Valor devolvido (R$)', 'Amount repaid (R$)')}
          <input inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))} aria-invalid={parcialInvalido} aria-describedby="regra-parcial"
            className={cx('num h-10 rounded-sm bg-superficie px-3 font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]', parcialInvalido && valorTexto && 'shadow-[inset_0_0_0_1px_var(--c-critico)]')} />
          <span id="regra-parcial" className="font-normal text-tinta-2">{tr(`Maior que zero e menor que ${brl(p.saldo_devolver)}.`, `Greater than zero and less than ${brl(p.saldo_devolver)}.`)}</span>
        </label>
      )}
      <label className="flex flex-col gap-1 text-[13px] font-medium">{tr('Observação (opcional)', 'Note (optional)')}
        <textarea rows={2} value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} placeholder={tr('Ex.: depósito identificado em 05/11', `E.g., deposit identified on ${dataCurta('2026-11-05')}`)}
          className="rounded-sm bg-superficie p-3 font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
      </label>
      <div><Botao variante="primario" disabled={!marcacao || parcialInvalido} carregando={marcar.isPending} onClick={() => void confirmar()}>{tr('Registrar marcação', 'Save repayment status')}</Botao></div>
    </fieldset>
  )
}

function PainelPrebate({ p, aoFechar }: { p: PrebateLinha; aoFechar: () => void }) {
  const x = projetar(p)
  const ativo = p.status === 'ativo'
  const marcado = ['devolvido', 'devolvido_parcial', 'nao_devolvido'].includes(p.status)
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={<><span className="num">{p.codigo}</span> · {p.cliente}</>}
      sub={tr(`${data(p.inicio)} a ${data(p.fim)} · vendedor ${p.vendedor}`, `${data(p.inicio)} to ${data(p.fim)} · sales rep ${p.vendedor}`)}
      rodape={<><LinkAcento para={`/verbas/acoes/${p.codigo}`}>{tr('Abrir a ação', 'Open the action')}</LinkAcento><LinkAcento para={`/clientes/${p.cliente_codigo}`}>{tr('Ver cliente', 'View customer')}</LinkAcento></>}>
      <p className="text-[14px]">{p.clausula_devolucao ? <StatusBadge tom="ok" icone={Check} contexto={CTX_PAINEL} dica={explicar('Contrato com cláusula de devolução', CTX_PAINEL)}>{tr('Contrato com cláusula de devolução', 'Contract with clawback clause')}</StatusBadge>
        : <StatusBadge tom="critico" contexto={CTX_PAINEL} dica={explicar('Sem cláusula de devolução', CTX_PAINEL)}>{tr('Sem cláusula de devolução', 'No clawback clause')}</StatusBadge>} · {tr('aprovado por Diretoria e Controller', 'approved by Leadership and Controller')}</p>
      <div>
        <h3 className="text-[14px]"><Termo contexto={CTX_PAINEL} dica={explicar('Ganho contra adiantado', CTX_PAINEL)}>{tr('Ganho contra adiantado', 'Earned vs. advanced')}</Termo></h3>
        <VerComoTabela tabela={<TabelaSimples contexto={CTX_PAINEL} cabecalho={[tr('Medida', 'Measure'), tr('% da meta', '% of target')]} linhas={[
          [tr('Atingimento hoje', 'Attainment today'), pct(p.atingimento)],
          ...(ativo ? [[tr('Projeção no ritmo atual', 'Projection at current pace'), pct(x.proj)]] : []),
          [tr('Marco de 80%', '80% milestone'), pct(0.8)],
          [tr('Meta', 'Target'), pct(1)],
        ]} />}>
          <BarraComMarcos valor={Number(p.atingimento)} projecao={ativo ? x.proj : undefined} maximo={1.2} rotulo={tr(`hoje ${pct(p.atingimento)}${ativo ? `, projeção ${pct(x.proj)}` : ''} da meta`, `today ${pct(p.atingimento)}${ativo ? `, projection ${pct(x.proj)}` : ''} of target`)}
            marcos={[{ valor: 0.8, rotulo: pct(0.8) }, { valor: 1, rotulo: tr('meta', 'target') }]} />
        </VerComoTabela>
        <p className="text-[13px] text-tinta-2">{tr(`hoje ${pct(p.atingimento)} da meta de ${litros(p.meta_litros)}${ativo ? ` · projeção ${pct(x.proj)}` : ''}`, `today ${pct(p.atingimento)} of the ${litros(p.meta_litros)} target${ativo ? ` · projection ${pct(x.proj)}` : ''}`)}</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {([
          ['Adiantado', tr('Adiantado', 'Advance paid'), p.adiantado],
          ativo ? ['Ganho projetado', tr('Ganho projetado', 'Projected earned'), x.ganhoProj] : ['Ganho', tr('Ganho', 'Earned'), p.ganho],
          ativo ? ['Devolução projetada', tr('Devolução projetada', 'Projected recovery'), x.devolucao] : ['Saldo a devolver', tr('Saldo a devolver', 'Balance to recover'), p.saldo_devolver],
        ] as [string, string, number][]).map(([chave, r, v]) => (
          <div key={chave} className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo contexto={CTX_PAINEL} dica={explicar(chave, CTX_PAINEL)}>{r}</Termo></span><b className="num block text-[18px]">{brl(v as number)}</b></div>
        ))}
      </div>
      {marcado && (
        <p className="text-[14px]"><StatusBadge tom={ST[p.status].tom} contexto={CTX} dica={explicar(ST[p.status].chave, CTX)}>{ST[p.status].r}</StatusBadge>{' '}
          {p.status === 'devolvido_parcial' ? <>{brl(p.valor_devolvido)} {tr('de', 'of')} {brl(p.saldo_devolver)}</> : p.status === 'devolvido' ? brl(p.valor_devolvido) : null}
          <span className="block text-[13px] text-tinta-2">{tr(`Marcado por ${p.marcado_por ?? 'n/d'} em ${data(p.marcado_em)}.`, `Recorded by ${p.marcado_por ?? 'n/a'} on ${data(p.marcado_em)}.`)}</span>
        </p>
      )}
      {p.status === 'clawback_aberto' && (p.pode_marcar
        ? <MarcarClawback p={p} />
        : <p className="rounded-md bg-superficie-2 p-3 text-[14px]">{EN
          ? <>Balance of <b className="num">{brl(p.saldo_devolver)}</b> awaiting the Controller's repayment update (repaid, partially repaid or not repaid).</>
          : <>Saldo de <b className="num">{brl(p.saldo_devolver)}</b> aguardando a marcação do Controller (devolvido, devolvido parcial ou não devolvido).</>}</p>)}
      <ComoCalculamos aberto>
        <p>{tr('Ganho = adiantado × atingimento (limitado a 100%)', 'Earned = advanced × attainment (capped at 100%)')}: {brl(p.adiantado)} × {pct(ativo ? x.proj : p.atingimento)} = {brl(ativo ? x.ganhoProj : p.ganho)}</p>
        <p>{ativo ? tr('Devolução projetada', 'Projected recovery') : tr('Saldo a devolver', 'Balance to recover')} = {tr('adiantado − ganho', 'advanced − earned')} = {brl(ativo ? x.devolucao : p.saldo_devolver)}</p>
        <p>{tr('Alerta "Risco de devolução": projeção abaixo de 100% faltando menos de 2 meses.', '"Clawback risk" alert: projection below 100% with less than 2 months left.')}</p>
      </ComoCalculamos>
      <Nota>{tr('A devolução acontece sempre fora do AIM. O portal só registra a marcação do Controller, com quem marcou e a data.', "Repayment always happens outside AIM. The portal only records the repayment status set by the Controller, with who recorded it and when.")}</Nota>
    </PainelLateral>
  )
}

export default function Prebates() {
  const [params, setParams] = useSearchParams()
  const q = useConsulta(['prebates'], async () => exigir<PrebateLinha[]>(await supabase.from('v_f4_prebate').select('*')))
  const pendentes = useConsulta(['prebates-aprovacao'], async () => exigir<AcaoLinha[]>(await supabase.from('v_f4_acao').select('*').eq('tipo_verba', 'PREBATE').eq('status', 'em_aprovacao')))
  const aba = params.get('aba') ?? 'ativos'
  const painel = params.get('painel')

  function mudar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (!valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const colunas = useMemo<Coluna<PrebateLinha>[]>(() => [
    { id: 'codigo', header: tr('Prebate', 'Prebate'), dica: explicar('Prebate', CTX), accessorKey: 'codigo', exportar: (p) => p.codigo, cell: ({ getValue }) => <b className="num">{getValue() as string}</b> },
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', CTX), accessorKey: 'cliente', exportar: (p) => p.cliente },
    { id: 'adiantado', header: tr('Adiantado', 'Advance paid'), dica: explicar('Adiantado', CTX), accessorFn: (p) => Number(p.adiantado), alinhar: 'direita', exportar: (p) => p.adiantado, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'ating', header: tr('Atingimento', 'Attainment'), dica: explicar('Atingimento', CTX), accessorFn: (p) => Number(p.atingimento), alinhar: 'direita', cell: ({ row: { original: p } }) => <span>{pct(p.atingimento)}{p.projecao !== null && p.status === 'ativo' ? <span className="block text-[12px] text-tinta-3">{tr('projeção', 'projection')} {pct(p.projecao)}</span> : null}</span> },
    { id: 'devolver', header: tr('A devolver', 'Balance to recover'), dica: explicar('A devolver', CTX), accessorFn: (p) => (p.status === 'ativo' ? projetar(p).devolucao : Number(p.saldo_devolver)), alinhar: 'direita', exportar: (p) => p.saldo_devolver,
      cell: ({ row: { original: p } }) => (p.status === 'ativo' ? <span>{brl(projetar(p).devolucao)}<span className="block text-[12px] text-tinta-3">{tr('projetado', 'projected')}</span></span>
        : <span>{brl(p.saldo_devolver)}{p.status === 'devolvido_parcial' && <span className="block text-[12px] text-tinta-3">{brl(p.valor_devolvido)} {tr('devolvidos', 'repaid')}</span>}</span>) },
    { id: 'status', header: tr('Situação', 'Status'), dica: explicar('Situação', CTX), accessorKey: 'status', cell: ({ row: { original: p } }) => (p.status === 'ativo' && projetar(p).risco ? <StatusBadge tom="critico" contexto={CTX} dica={explicar('Risco de devolução', CTX)}>{tr('Risco de devolução', 'Clawback risk')}</StatusBadge>
      : p.status === 'ativo' ? <StatusBadge tom="ok" contexto={CTX} dica={explicar('No ritmo', CTX)}>{tr('No ritmo', 'On pace')}</StatusBadge>
        : <span className="flex flex-col items-start gap-0.5"><StatusBadge tom={ST[p.status]?.tom ?? 'neutro'} contexto={CTX} dica={p.status === 'clawback_aberto' ? explicar('Selo aguardando marcação', CTX) : explicar(ST[p.status]?.chave ?? p.status, CTX)}>{ST[p.status]?.r ?? p.status}</StatusBadge>{p.marcado_em && <span className="text-[12px] text-tinta-3">{p.marcado_por}, {data(p.marcado_em)}</span>}</span>) },
  ], [])

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (!q.data) return <Carregando />
  const ativos = q.data.filter((p) => p.status === 'ativo' && p.status_acao !== 'em_aprovacao')
  const emAprovacao = pendentes.data ?? []
  const encerrados = q.data.filter((p) => p.status !== 'ativo')
  const aguardando = encerrados.filter((p) => p.status === 'clawback_aberto')
  const adiantado = ativos.reduce((s, p) => s + Number(p.adiantado), 0)
  const ganho = ativos.reduce((s, p) => s + projetar(p).ganhoHoje, 0)
  const risco = ativos.filter((p) => projetar(p).risco).sort((a, b) => b.adiantado - a.adiantado)
  const maior = risco[0]
  const linhas = aba === 'encerrados' ? encerrados : ativos
  const sel = q.data.find((p) => p.codigo === painel)
  const mesesFaltando = maior ? Math.max(0, Math.round(diasEntre(HOJE, maior.fim) / 30)) : 0

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Prebates e clawback', 'Prebates & clawback') }]} />
      <CabecalhoPagina titulo={tr('Prebates e clawback', 'Prebates & clawback')} pergunta={tr('Quanto adiantei, quanto foi ganho e quanto volta?', 'How much did I advance, how much was earned, and how much comes back?')} />
      <GradeKpis>
        <KpiCard rotulo={tr('Adiantado (prebates ativos)', 'Advance paid (active prebates)')} contexto={CTX} dica={explicar('Adiantado (prebates ativos)', CTX)} valor={brl(adiantado)} comparacao={tr(`${ativos.length} prebates`, `${ativos.length} ${ativos.length === 1 ? 'prebate' : 'prebates'}`)} />
        <KpiCard rotulo={tr('Ganho até agora', 'Earned so far')} contexto={CTX} dica={explicar('Ganho até agora', CTX)} valor={brl(ganho)} comparacao={tr('adiantado × atingimento de hoje', "advanced × today's attainment")} />
        <KpiCard rotulo={tr('Devolução projetada', 'Projected recovery')} contexto={CTX} dica={explicar('Devolução projetada', CTX)} valor={brl(risco.reduce((s, p) => s + projetar(p).devolucao, 0))} rodapeTom="atencao" comparacao={maior ? tr(`${brl(projetar(maior).devolucao)} na ${maior.cliente}`, `${brl(projetar(maior).devolucao)} at ${maior.cliente}`) : tr('nenhum em risco', 'none at risk')} />
        <KpiCard rotulo={tr('Aguardando marcação do Controller', 'Awaiting repayment update')} contexto={CTX} dica={explicar('Aguardando marcação do Controller', CTX)} valor={brl(aguardando.reduce((s, p) => s + emAberto(p), 0))} rodapeTom="critico" para="/verbas/prebates?aba=encerrados"
          comparacao={EN ? `${aguardando.length} closed ${aguardando.length === 1 ? 'prebate' : 'prebates'} with a balance to recover` : `${aguardando.length} ${aguardando.length === 1 ? 'prebate encerrado' : 'prebates encerrados'} com saldo a devolver`} />
      </GradeKpis>
      <Cartao rotulo={tr('Prebates', 'Prebates')}>
        <Abas rotulo={tr('Situação', 'Status')} itens={[
          { rotulo: tr('Ativos', 'Active'), contador: ativos.length, ativo: aba === 'ativos', aoClicar: () => mudar('aba', null) },
          { rotulo: tr('Em aprovação', 'In approval'), contador: emAprovacao.length, ativo: aba === 'aprovacao', aoClicar: () => mudar('aba', 'aprovacao') },
          { rotulo: tr('Encerrados', 'Closed'), contador: encerrados.length, ativo: aba === 'encerrados', aoClicar: () => mudar('aba', 'encerrados') },
        ]} />
        <Dica texto={explicar('Lista de prebates', CTX)}><h2 className="mb-3 mt-5 text-[16px]">{EN
          ? aba === 'ativos' && maior ? `${maior.cliente} is at ${pct(maior.atingimento)} of target with ${mesesFaltando} ${mesesFaltando === 1 ? 'month' : 'months'} left`
            : aba === 'encerrados' ? `${linhas.length} closed ${linhas.length === 1 ? 'prebate' : 'prebates'}; ${aguardando.length} ${aguardando.length === 1 ? 'awaits' : 'await'} a repayment update, at the top of the list` : `${linhas.length} ${linhas.length === 1 ? 'prebate' : 'prebates'}`
          : aba === 'ativos' && maior ? `${maior.cliente} está em ${pct(maior.atingimento)} da meta faltando ${mesesFaltando} ${mesesFaltando === 1 ? 'mês' : 'meses'}`
            : aba === 'encerrados' ? `${linhas.length} prebates encerrados; ${aguardando.length} ${aguardando.length === 1 ? 'aguarda' : 'aguardam'} a marcação do Controller, no topo da lista` : `${linhas.length} prebates`}</h2></Dica>
        {aba === 'aprovacao' ? (
          <ul className="flex flex-col gap-2">{emAprovacao.map((a) => (
            <li key={a.codigo} className="flex flex-wrap items-center gap-3 rounded-md bg-superficie-2 p-3 text-[14px]">
              <b className="num">{a.codigo}</b>{a.cliente} · {brl(a.valor)} · {a.metrica_prevista ?? ''}
              {a.clausula_devolucao ? <StatusBadge tom="ok" icone={Check} contexto={CTX} dica={explicar('Cláusula de devolução', CTX)}>{tr('Cláusula de devolução', 'Clawback clause')}</StatusBadge>
                : <StatusBadge tom="critico" contexto={CTX} dica={explicar('Sem cláusula', CTX)}>{tr('Sem cláusula', 'No clause')}</StatusBadge>}
              <span className="ml-auto"><LinkAcento para={`/pendencias?painel=${a.codigo}`}>{tr('Abrir na fila de aprovação', 'Open in the approval queue')}</LinkAcento></span>
            </li>))}
          </ul>
        ) : <TabelaDados key={aba} dados={linhas} colunas={colunas} contexto={CTX} rotulo={tr('Prebates', 'Prebates')} arquivo="prebates" aoClicarLinha={(p) => mudar('painel', p.codigo)}
          ordemInicial={aba === 'encerrados' ? [{ id: 'devolver', desc: true }] : [{ id: 'adiantado', desc: true }]}
          linhaDestacada={(p) => (p.status === 'ativo' ? projetar(p).risco && p.codigo === maior?.codigo : p.status === 'clawback_aberto')} />}
        <div className="mt-3"><Nota>{EN
          ? `Totals = sum of active prebates. ${inteiroBR(risco.length)} active ${risco.length === 1 ? 'prebate' : 'prebates'} with projection below 100% and less than 2 months left. Repayment happens outside AIM; the Controller records it as repaid, partially repaid or not repaid.`
          : <>Totais = soma dos ativos. {inteiroBR(risco.length)} prebates ativos com projeção abaixo de 100% faltando menos de 2 meses. A devolução é feita fora do AIM; o Controller marca devolvido, devolvido parcial ou não devolvido.</>}</Nota></div>
      </Cartao>
      {sel && <PainelPrebate p={sel} aoFechar={() => mudar('painel', null)} />}
    </>
  )
}
