/**
 * Contratos de Co-Op e Display (caminho B da P1): ao bater a meta do trimestre, o percentual do contrato sobre o
 * faturado vira saldo de marketing e imagem, válido por 3 meses depois do fim do trimestre; o que não é usado vence
 * e reverte a provisão. Usado na Carteira, na Validade e no Cliente 360.
 */
import { useMemo } from 'react'
import { CabecalhoCartao, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, Nota, StatusBadge, type Tom } from '@/componentes/base'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { todasAsLinhas, useConsulta } from '@/dados/consulta'
import { supabase } from '@/lib/supabase'
import { brl, data, inteiroBR, litros, pct } from '@/lib/formato'
import { EN, tr } from '@/lib/idioma'

export interface ContratoLinha {
  campanha_id: number; campanha_codigo: string; id_operacoes: string | null; cliente_id: number; cliente_codigo: string
  cliente: string; regiao_id: number; vendedor_id: number; trimestre: string; inicio: string; fim: string
  meta_litros: number; realizado_litros: number; atingimento: number | null; faturado: number; atingiu: boolean | null
  pct: number; saldo: number; validade: string | null; dias_para_vencer: number | null; verba_id: number | null
  verba_codigo: string | null; disponivel: number; comprometido: number; nc_emitida: number; revertido: number; status: string
}

const CTX = 'campanhas-contrato'

/** `chave`: rótulo em português, usado para achar a dica no glossário. */
export const STATUS_CONTRATO: Record<string, { chave: string; rotulo: string; tom: Tom }> = {
  em_apuracao: { chave: 'Em apuração', rotulo: tr('Em apuração', 'Being settled'), tom: 'neutro' },
  nao_atingiu: { chave: 'Não bateu a meta', rotulo: tr('Não bateu a meta', 'Missed the target'), tom: 'neutro' },
  disponivel: { chave: 'Saldo disponível', rotulo: tr('Saldo disponível', 'Balance available'), tom: 'ok' },
  utilizado: { chave: 'Utilizado', rotulo: tr('Utilizado', 'Used'), tom: 'info' },
  vencido: { chave: 'Vencido, revertido', rotulo: tr('Vencido, revertido', 'Expired, reversed'), tom: 'atencao' },
}

/** "2026T3" → "3º tri 2026" (inglês: "Q3 2026"). */
export function nomeTrimestre(t: string): string {
  const [a, q] = t.split('T')
  return EN ? `Q${q} ${a}` : `${q}º tri ${a}`
}

/** Linhas de contrato no escopo do perfil (a RLS limita vendedor e gerente); com cliente, só as dele. */
export function useContratos(clienteId?: number) {
  return useConsulta(['contratos', clienteId ?? 'todos'], () => todasAsLinhas<ContratoLinha>((de, ate) => {
    let q = supabase.from('v_p1_contrato').select('*')
    if (clienteId) q = q.eq('cliente_id', clienteId)
    return q.order('trimestre', { ascending: false }).order('cliente_id').range(de, ate)
  }))
}

const soma = (l: ContratoLinha[], k: 'saldo' | 'disponivel' | 'comprometido' | 'nc_emitida' | 'revertido') => l.reduce((s, x) => s + Number(x[k] ?? 0), 0)

function Resumo({ linhas }: { linhas: ContratoLinha[] }) {
  // [rótulo em português (chave da dica), rótulo no idioma ativo, valor]
  const itens: [string, string, number][] = [
    ['Disponível', tr('Disponível', 'Available'), soma(linhas, 'disponivel')], ['Comprometido em ações', tr('Comprometido em ações', 'Committed in actions'), soma(linhas, 'comprometido')],
    ['NC emitida', tr('NC emitida', 'Credit notes issued'), soma(linhas, 'nc_emitida')], ['Vencido e revertido', tr('Vencido e revertido', 'Expired and reversed'), soma(linhas, 'revertido')],
  ]
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {itens.map(([chave, r, v]) => (
        <div key={chave} className="rounded-md bg-superficie-2 p-3"><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar(chave, CTX)}>{r}</Termo></dt><dd className="num text-[20px] font-semibold">{brl(v)}</dd></div>
      ))}
    </dl>
  )
}

/** Carteira e Validade: saldo dos contratos por trimestre e os clientes com saldo para usar. */
export function BlocoContratos() {
  const q = useContratos()
  const porTrimestre = useMemo(() => {
    const mapa = new Map<string, ContratoLinha[]>()
    ;(q.data ?? []).forEach((l) => mapa.set(l.trimestre, [...(mapa.get(l.trimestre) ?? []), l]))
    return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 5)
  }, [q.data])
  const comSaldo = useMemo(() => (q.data ?? []).filter((l) => Number(l.disponivel) + Number(l.comprometido) > 0), [q.data])
  const colunas = useMemo<Coluna<ContratoLinha>[]>(() => [
    { id: 'cliente', header: tr('Cliente', 'Customer'), dica: explicar('Cliente', CTX), accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <span><b>{l.cliente}</b><span className="num block text-[12px] text-tinta-3">{l.cliente_codigo} · {l.verba_codigo}</span></span> },
    { id: 'tri', header: tr('Trimestre', 'Quarter'), dica: explicar('Trimestre', CTX), accessorKey: 'trimestre', exportar: (l) => l.trimestre, cell: ({ getValue }) => nomeTrimestre(getValue() as string) },
    { id: 'saldo', header: tr('Saldo gerado', 'Balance generated'), dica: explicar('Saldo gerado', CTX), accessorFn: (l) => Number(l.saldo), alinhar: 'direita', exportar: (l) => l.saldo, cell: ({ row: { original: l } }) => <span>{brl(l.saldo)}<span className="block text-[12px] text-tinta-3">{pct(l.pct, 1)} {tr('de', 'of')} {brl(l.faturado)}</span></span> },
    { id: 'disp', header: tr('Disponível', 'Available'), dica: explicar('Disponível', CTX), accessorFn: (l) => Number(l.disponivel), alinhar: 'direita', exportar: (l) => l.disponivel, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'comp', header: tr('Comprometido', 'Committed'), dica: explicar('Comprometido', CTX), accessorFn: (l) => Number(l.comprometido), alinhar: 'direita', exportar: (l) => l.comprometido, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'validade', header: tr('Validade', 'Expires'), dica: explicar('Validade', CTX), accessorKey: 'validade', exportar: (l) => l.validade ?? '', cell: ({ row: { original: l } }) => <span className="num">{data(l.validade)}{l.dias_para_vencer !== null && <span className="block text-[12px] text-tinta-3">{inteiroBR(l.dias_para_vencer)} {tr('dias', l.dias_para_vencer === 1 ? 'day' : 'days')}</span>}</span> },
  ], [])
  if (q.error) return <Erro mensagem={(q.error as Error).message} aoTentarDeNovo={() => void q.refetch()} />
  if (!q.data) return <Carregando />
  if (q.data.length === 0) return null
  const contrato = q.data[0]
  return (
    <Cartao rotulo={tr('Contratos de Co-Op e Display', 'Co-Op and Display contracts')}>
      <CabecalhoCartao titulo={tr('Contratos de Co-Op e Display', 'Co-Op and Display contracts')} dica={explicar('Contratos de Co-Op e Display', CTX)} contexto={CTX}
        sub={tr(`Contrato ${contrato.campanha_codigo}${contrato.id_operacoes ? ` · ID ${contrato.id_operacoes}` : ''} · ao bater a meta do trimestre, ${pct(contrato.pct, 1)} do faturado vira saldo de marketing e imagem, válido por 3 meses`,
          `Contract ${contrato.campanha_codigo}${contrato.id_operacoes ? ` · ID ${contrato.id_operacoes}` : ''} · when the quarterly target is hit, ${pct(contrato.pct, 1)} of invoiced sales becomes a marketing and visibility balance, valid for 3 months`)} />
      <Resumo linhas={q.data} />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-[14px]" aria-label={tr('Contratos por trimestre', 'Contracts by quarter')}>
          <thead><tr className="text-left text-[13px] text-tinta-3">
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX} dica={explicar('Trimestre', CTX)}>{tr('Trimestre', 'Quarter')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Bateram a meta', CTX)}>{tr('Bateram a meta', 'Hit the target')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Saldo gerado', CTX)}>{tr('Saldo gerado', 'Balance generated')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('NC emitida', CTX)}>{tr('NC emitida', 'Credit notes issued')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Revertido', CTX)}>{tr('Revertido', 'Reversed')}</Termo></th>
            <th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Disponível', CTX)}>{tr('Disponível', 'Available')}</Termo></th>
          </tr></thead>
          <tbody>{porTrimestre.map(([t, l]) => (
            <tr key={t}>
              <td className="border-b border-linha py-2.5">{nomeTrimestre(t)}{l.every((x) => x.status === 'em_apuracao') && <span className="ml-2"><StatusBadge tom="neutro" contexto={CTX} dica={explicar('Em apuração', CTX)}>{tr('Em apuração', 'Being settled')}</StatusBadge></span>}</td>
              <td className="num border-b border-linha px-3 py-2.5 text-right">{l.filter((x) => x.atingiu).length} {tr('de', 'of')} {l.length}</td>
              <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(soma(l, 'saldo'))}</td>
              <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(soma(l, 'nc_emitida'))}</td>
              <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(soma(l, 'revertido'))}</td>
              <td className="num border-b border-linha py-2.5 text-right font-semibold">{brl(soma(l, 'disponivel'))}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {comSaldo.length > 0 && (
        <div className="mt-6">
          <Dica texto={explicar('Clientes com saldo', CTX)}><h3 className="mb-3 text-[15px]">{comSaldo.length} {EN ? (comSaldo.length === 1 ? 'customer with a contract balance to use' : 'customers with a contract balance to use') : comSaldo.length === 1 ? 'cliente com saldo de contrato para usar' : 'clientes com saldo de contrato para usar'}</h3></Dica>
          <TabelaDados dados={comSaldo} colunas={colunas} contexto={CTX} rotulo={tr('Saldo de contrato por cliente', 'Contract balance by customer')} arquivo={tr('contratos-saldo', 'contract-balances')} porPagina={8} ordemInicial={[{ id: 'disp', desc: true }]} />
        </div>
      )}
      <div className="mt-3"><Nota>{tr('O vendedor cria a ação de Co-Op ou Display dentro do saldo, sem aprovação de pagamento; a ação herda o ID do contrato e sai em NC depois da evidência validada. Saldo não usado no prazo vence e reverte a provisão.', 'The sales rep creates the Co-Op or Display action within the balance, with no payment approval; the action inherits the contract ID and pays out as a credit note once proof of execution is validated. Balance not used in time expires and the accrual is reversed.')}</Nota></div>
    </Cartao>
  )
}

/** Cliente 360: o contrato do cliente, trimestre a trimestre. */
export function ContratoCliente({ clienteId, criarAcao }: { clienteId: number; criarAcao?: boolean }) {
  const q = useContratos(clienteId)
  if (q.error) return <Erro mensagem={(q.error as Error).message} aoTentarDeNovo={() => void q.refetch()} />
  if (!q.data) return <Carregando />
  if (q.data.length === 0) return <EstadoVazio titulo={tr('Cliente sem contrato de Co-Op e Display.', 'Customer has no Co-Op and Display contract.')} />
  const linhas = q.data.slice(0, 6)
  const c = q.data[0]
  const comSaldo = q.data.find((l) => Number(l.disponivel) > 0 && l.verba_codigo)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-tinta-2">{EN
        ? `Contract ${c.campanha_codigo}${c.id_operacoes ? ` (ID ${c.id_operacoes})` : ''}: ${pct(c.pct, 1)} of the quarter's invoiced sales when the target is hit; balance valid for 3 months after the quarter ends.`
        : <>Contrato {c.campanha_codigo}{c.id_operacoes ? ` (ID ${c.id_operacoes})` : ''}: {pct(c.pct, 1)} do faturado do trimestre ao bater a meta; saldo válido por 3 meses depois do fim do trimestre.</>}</p>
      <Resumo linhas={q.data} />
      <div className="overflow-x-auto">
        <table className="w-full text-[14px]" aria-label={tr('Contrato do cliente por trimestre', 'Customer contract by quarter')}>
          <thead><tr className="text-left text-[13px] text-tinta-3">
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX} dica={explicar('Trimestre', CTX)}>{tr('Trimestre', 'Quarter')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Realizado / meta', CTX)}>{tr('Realizado / meta', 'Actual / target')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Saldo', CTX)}>{tr('Saldo', 'Balance')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Disponível', CTX)}>{tr('Disponível', 'Available')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 font-medium"><Termo contexto={CTX} dica={explicar('Validade', CTX)}>{tr('Validade', 'Expires')}</Termo></th>
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX} dica={explicar('Situação', CTX)}>{tr('Situação', 'Status')}</Termo></th>
          </tr></thead>
          <tbody>{linhas.map((l) => {
            const st = STATUS_CONTRATO[l.status] ?? { chave: l.status, rotulo: l.status, tom: 'neutro' as const }
            return (
              <tr key={l.trimestre}>
                <td className="border-b border-linha py-2.5">{nomeTrimestre(l.trimestre)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{litros(l.realizado_litros)} / {litros(l.meta_litros)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(l.saldo)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(l.disponivel)}</td>
                <td className="num border-b border-linha px-3 py-2.5">{l.validade ? data(l.validade) : tr('n/d', 'n/a')}</td>
                <td className="border-b border-linha py-2.5"><StatusBadge tom={st.tom} contexto={CTX} dica={explicar(st.chave, CTX)}>{st.rotulo}</StatusBadge></td>
              </tr>
            )
          })}</tbody>
        </table>
      </div>
      {criarAcao && comSaldo && <LinkAcento para={`/verbas/acoes/nova?verba=${comSaldo.verba_codigo}`}>{tr(`Criar ação no saldo do contrato (${brl(comSaldo.disponivel)})`, `Create action from the contract balance (${brl(comSaldo.disponivel)})`)}</LinkAcento>}
    </div>
  )
}
