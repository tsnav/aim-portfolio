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
import { brl, data, inteiroBR, litros, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { Migalhas } from '@/shell/Layout'
import { useAviso } from '@/shell/aviso'

const ST: Record<string, { r: string; tom: Tom }> = {
  ativo: { r: 'Ativo', tom: 'info' }, quitado: { r: 'Quitado', tom: 'ok' },
  clawback_aberto: { r: 'Aguardando marcação do Controller', tom: 'critico' },
  devolvido: { r: 'Devolvido', tom: 'ok' }, devolvido_parcial: { r: 'Devolvido parcial', tom: 'atencao' }, nao_devolvido: { r: 'Não devolvido', tom: 'critico' },
}

const CTX = 'campanhas-prebates'
const CTX_PAINEL = 'campanhas-prebate-painel'

type Marcacao = 'devolvido' | 'devolvido_parcial' | 'nao_devolvido'
const MARCACOES: { valor: Marcacao; rotulo: string }[] = [
  { valor: 'devolvido', rotulo: 'Devolvido (todo o saldo)' },
  { valor: 'devolvido_parcial', rotulo: 'Devolvido parcial' },
  { valor: 'nao_devolvido', rotulo: 'Não devolvido' },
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
  const valor = Number(valorTexto.replace(/\./g, '').replace(',', '.')) || 0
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
      avisar(`${p.codigo} marcado como ${ST[marcacao ?? '']?.r.toLowerCase() ?? marcacao}.`)
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível marcar.', { tom: 'erro' })
    }
  }
  return (
    <fieldset className="flex flex-col gap-3 rounded-md bg-superficie-2 p-4">
      <legend className="sr-only">Marcar a devolução</legend>
      <p className="text-[14px] font-semibold">O que aconteceu com os {brl(p.saldo_devolver)}?</p>
      <div className="flex flex-col gap-2">
        {MARCACOES.map((m) => (
          <label key={m.valor} className="flex min-h-6 cursor-pointer items-center gap-2 text-[14px]">
            <input type="radio" name={`marcacao-${p.codigo}`} value={m.valor} checked={marcacao === m.valor} onChange={() => setMarcacao(m.valor)} className="h-4 w-4 accent-[#A94A24]" />
            {m.rotulo}
          </label>
        ))}
      </div>
      {marcacao === 'devolvido_parcial' && (
        <label className="flex max-w-xs flex-col gap-1 text-[13px] font-medium">Valor devolvido (R$)
          <input inputMode="decimal" value={valorTexto} onChange={(e) => setValorTexto(e.target.value.replace(/[^\d.,]/g, ''))} aria-invalid={parcialInvalido} aria-describedby="regra-parcial"
            className={cx('num h-10 rounded-sm bg-superficie px-3 font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]', parcialInvalido && valorTexto && 'shadow-[inset_0_0_0_1px_var(--c-critico)]')} />
          <span id="regra-parcial" className="font-normal text-tinta-2">Maior que zero e menor que {brl(p.saldo_devolver)}.</span>
        </label>
      )}
      <label className="flex flex-col gap-1 text-[13px] font-medium">Observação (opcional)
        <textarea rows={2} value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: depósito identificado em 05/11"
          className="rounded-sm bg-superficie p-3 font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
      </label>
      <div><Botao variante="primario" disabled={!marcacao || parcialInvalido} carregando={marcar.isPending} onClick={() => void confirmar()}>Registrar marcação</Botao></div>
    </fieldset>
  )
}

function PainelPrebate({ p, aoFechar }: { p: PrebateLinha; aoFechar: () => void }) {
  const x = projetar(p)
  const ativo = p.status === 'ativo'
  const marcado = ['devolvido', 'devolvido_parcial', 'nao_devolvido'].includes(p.status)
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={<><span className="num">{p.codigo}</span> · {p.cliente}</>}
      sub={`${data(p.inicio)} a ${data(p.fim)} · vendedor ${p.vendedor}`} rodape={<><LinkAcento para={`/verbas/acoes/${p.codigo}`}>Abrir a ação</LinkAcento><LinkAcento para={`/clientes/${p.cliente_codigo}`}>Ver cliente</LinkAcento></>}>
      <p className="text-[14px]">{p.clausula_devolucao ? <StatusBadge tom="ok" icone={Check} contexto={CTX_PAINEL}>Contrato com cláusula de devolução</StatusBadge> : <StatusBadge tom="critico" contexto={CTX_PAINEL}>Sem cláusula de devolução</StatusBadge>} · aprovado por Diretoria e Controller</p>
      <div>
        <h3 className="text-[14px]"><Termo contexto={CTX_PAINEL}>Ganho contra adiantado</Termo></h3>
        <VerComoTabela tabela={<TabelaSimples contexto={CTX_PAINEL} cabecalho={['Medida', '% da meta']} linhas={[
          ['Atingimento hoje', pct(p.atingimento)],
          ...(ativo ? [['Projeção no ritmo atual', pct(x.proj)]] : []),
          ['Marco de 80%', pct(0.8)],
          ['Meta', pct(1)],
        ]} />}>
          <BarraComMarcos valor={Number(p.atingimento)} projecao={ativo ? x.proj : undefined} maximo={1.2} rotulo={`hoje ${pct(p.atingimento)}${ativo ? `, projeção ${pct(x.proj)}` : ''} da meta`}
            marcos={[{ valor: 0.8, rotulo: '80%' }, { valor: 1, rotulo: 'meta' }]} />
        </VerComoTabela>
        <p className="text-[13px] text-tinta-2">hoje {pct(p.atingimento)} da meta de {litros(p.meta_litros)}{ativo ? ` · projeção ${pct(x.proj)}` : ''}</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[['Adiantado', p.adiantado], [ativo ? 'Ganho projetado' : 'Ganho', ativo ? x.ganhoProj : p.ganho], [ativo ? 'Devolução projetada' : 'Saldo a devolver', ativo ? x.devolucao : p.saldo_devolver]].map(([r, v]) => (
          <div key={r as string} className="rounded-md bg-superficie-2 p-3"><span className="text-[12px] text-tinta-2"><Termo contexto={CTX_PAINEL}>{r}</Termo></span><b className="num block text-[18px]">{brl(v as number)}</b></div>
        ))}
      </div>
      {marcado && (
        <p className="text-[14px]"><StatusBadge tom={ST[p.status].tom} contexto={CTX}>{ST[p.status].r}</StatusBadge>{' '}
          {p.status === 'devolvido_parcial' ? <>{brl(p.valor_devolvido)} de {brl(p.saldo_devolver)}</> : p.status === 'devolvido' ? brl(p.valor_devolvido) : null}
          <span className="block text-[13px] text-tinta-2">Marcado por {p.marcado_por ?? 'n/d'} em {data(p.marcado_em)}.</span>
        </p>
      )}
      {p.status === 'clawback_aberto' && (p.pode_marcar
        ? <MarcarClawback p={p} />
        : <p className="rounded-md bg-superficie-2 p-3 text-[14px]">Saldo de <b className="num">{brl(p.saldo_devolver)}</b> aguardando a marcação do Controller (devolvido, devolvido parcial ou não devolvido).</p>)}
      <ComoCalculamos aberto>
        <p>Ganho = adiantado × atingimento (limitado a 100%): {brl(p.adiantado)} × {pct(ativo ? x.proj : p.atingimento)} = {brl(ativo ? x.ganhoProj : p.ganho)}</p>
        <p>{ativo ? 'Devolução projetada' : 'Saldo a devolver'} = adiantado − ganho = {brl(ativo ? x.devolucao : p.saldo_devolver)}</p>
        <p>Alerta "Risco de devolução": projeção abaixo de 100% faltando menos de 2 meses.</p>
      </ComoCalculamos>
      <Nota>A devolução acontece sempre fora do AIM. O portal só registra a marcação do Controller, com quem marcou e a data.</Nota>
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
    { id: 'codigo', header: 'Prebate', accessorKey: 'codigo', exportar: (p) => p.codigo, cell: ({ getValue }) => <b className="num">{getValue() as string}</b> },
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (p) => p.cliente },
    { id: 'adiantado', header: 'Adiantado', accessorFn: (p) => Number(p.adiantado), alinhar: 'direita', exportar: (p) => p.adiantado, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'ating', header: 'Atingimento', accessorFn: (p) => Number(p.atingimento), alinhar: 'direita', cell: ({ row: { original: p } }) => <span>{pct(p.atingimento)}{p.projecao !== null && p.status === 'ativo' ? <span className="block text-[12px] text-tinta-3">projeção {pct(p.projecao)}</span> : null}</span> },
    { id: 'devolver', header: 'A devolver', accessorFn: (p) => (p.status === 'ativo' ? projetar(p).devolucao : Number(p.saldo_devolver)), alinhar: 'direita', exportar: (p) => p.saldo_devolver,
      cell: ({ row: { original: p } }) => (p.status === 'ativo' ? <span>{brl(projetar(p).devolucao)}<span className="block text-[12px] text-tinta-3">projetado</span></span>
        : <span>{brl(p.saldo_devolver)}{p.status === 'devolvido_parcial' && <span className="block text-[12px] text-tinta-3">{brl(p.valor_devolvido)} devolvidos</span>}</span>) },
    { id: 'status', header: 'Situação', accessorKey: 'status', cell: ({ row: { original: p } }) => (p.status === 'ativo' && projetar(p).risco ? <StatusBadge tom="critico" contexto={CTX}>Risco de devolução</StatusBadge>
      : p.status === 'ativo' ? <StatusBadge tom="ok" contexto={CTX}>No ritmo</StatusBadge>
        : <span className="flex flex-col items-start gap-0.5"><StatusBadge tom={ST[p.status]?.tom ?? 'neutro'} contexto={CTX} dica={p.status === 'clawback_aberto' ? explicar('Selo aguardando marcação', CTX) : undefined}>{ST[p.status]?.r ?? p.status}</StatusBadge>{p.marcado_em && <span className="text-[12px] text-tinta-3">{p.marcado_por}, {data(p.marcado_em)}</span>}</span>) },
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
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Prebates e clawback' }]} />
      <CabecalhoPagina titulo="Prebates e clawback" pergunta="Quanto adiantei, quanto foi ganho e quanto volta?" />
      <GradeKpis>
        <KpiCard rotulo="Adiantado (prebates ativos)" contexto={CTX} valor={brl(adiantado)} comparacao={`${ativos.length} prebates`} />
        <KpiCard rotulo="Ganho até agora" contexto={CTX} valor={brl(ganho)} comparacao="adiantado × atingimento de hoje" />
        <KpiCard rotulo="Devolução projetada" contexto={CTX} valor={brl(risco.reduce((s, p) => s + projetar(p).devolucao, 0))} rodapeTom="atencao" comparacao={maior ? `${brl(projetar(maior).devolucao)} na ${maior.cliente}` : 'nenhum em risco'} />
        <KpiCard rotulo="Aguardando marcação do Controller" contexto={CTX} valor={brl(aguardando.reduce((s, p) => s + emAberto(p), 0))} rodapeTom="critico" para="/verbas/prebates?aba=encerrados"
          comparacao={`${aguardando.length} ${aguardando.length === 1 ? 'prebate encerrado' : 'prebates encerrados'} com saldo a devolver`} />
      </GradeKpis>
      <Cartao rotulo="Prebates">
        <Abas rotulo="Situação" itens={[
          { rotulo: 'Ativos', contador: ativos.length, ativo: aba === 'ativos', aoClicar: () => mudar('aba', null) },
          { rotulo: 'Em aprovação', contador: emAprovacao.length, ativo: aba === 'aprovacao', aoClicar: () => mudar('aba', 'aprovacao') },
          { rotulo: 'Encerrados', contador: encerrados.length, ativo: aba === 'encerrados', aoClicar: () => mudar('aba', 'encerrados') },
        ]} />
        <Dica texto={explicar('Lista de prebates', CTX)}><h2 className="mb-3 mt-5 text-[16px]">{aba === 'ativos' && maior ? `${maior.cliente} está em ${pct(maior.atingimento)} da meta faltando ${mesesFaltando} ${mesesFaltando === 1 ? 'mês' : 'meses'}`
          : aba === 'encerrados' ? `${linhas.length} prebates encerrados; ${aguardando.length} ${aguardando.length === 1 ? 'aguarda' : 'aguardam'} a marcação do Controller, no topo da lista` : `${linhas.length} prebates`}</h2></Dica>
        {aba === 'aprovacao' ? (
          <ul className="flex flex-col gap-2">{emAprovacao.map((a) => (
            <li key={a.codigo} className="flex flex-wrap items-center gap-3 rounded-md bg-superficie-2 p-3 text-[14px]">
              <b className="num">{a.codigo}</b>{a.cliente} · {brl(a.valor)} · {a.metrica_prevista ?? ''}
              {a.clausula_devolucao ? <StatusBadge tom="ok" icone={Check} contexto={CTX}>Cláusula de devolução</StatusBadge> : <StatusBadge tom="critico" contexto={CTX}>Sem cláusula</StatusBadge>}
              <span className="ml-auto"><LinkAcento para={`/pendencias?painel=${a.codigo}`}>Abrir na fila de aprovação</LinkAcento></span>
            </li>))}
          </ul>
        ) : <TabelaDados key={aba} dados={linhas} colunas={colunas} contexto={CTX} rotulo="Prebates" arquivo="prebates" aoClicarLinha={(p) => mudar('painel', p.codigo)}
          ordemInicial={aba === 'encerrados' ? [{ id: 'devolver', desc: true }] : [{ id: 'adiantado', desc: true }]}
          linhaDestacada={(p) => (p.status === 'ativo' ? projetar(p).risco && p.codigo === maior?.codigo : p.status === 'clawback_aberto')} />}
        <div className="mt-3"><Nota>Totais = soma dos ativos. {inteiroBR(risco.length)} prebates ativos com projeção abaixo de 100% faltando menos de 2 meses. A devolução é feita fora do AIM; o Controller marca devolvido, devolvido parcial ou não devolvido.</Nota></div>
      </Cartao>
      {sel && <PainelPrebate p={sel} aoFechar={() => mudar('painel', null)} />}
    </>
  )
}
