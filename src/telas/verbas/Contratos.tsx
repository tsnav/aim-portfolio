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

export interface ContratoLinha {
  campanha_id: number; campanha_codigo: string; id_operacoes: string | null; cliente_id: number; cliente_codigo: string
  cliente: string; regiao_id: number; vendedor_id: number; trimestre: string; inicio: string; fim: string
  meta_litros: number; realizado_litros: number; atingimento: number | null; faturado: number; atingiu: boolean | null
  pct: number; saldo: number; validade: string | null; dias_para_vencer: number | null; verba_id: number | null
  verba_codigo: string | null; disponivel: number; comprometido: number; nc_emitida: number; revertido: number; status: string
}

const CTX = 'campanhas-contrato'

export const STATUS_CONTRATO: Record<string, { rotulo: string; tom: Tom }> = {
  em_apuracao: { rotulo: 'Em apuração', tom: 'neutro' },
  nao_atingiu: { rotulo: 'Não bateu a meta', tom: 'neutro' },
  disponivel: { rotulo: 'Saldo disponível', tom: 'ok' },
  utilizado: { rotulo: 'Utilizado', tom: 'info' },
  vencido: { rotulo: 'Vencido, revertido', tom: 'atencao' },
}

/** "2026T3" → "3º tri 2026". */
export function nomeTrimestre(t: string): string {
  const [a, q] = t.split('T')
  return `${q}º tri ${a}`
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
  const itens: [string, number][] = [
    ['Disponível', soma(linhas, 'disponivel')], ['Comprometido em ações', soma(linhas, 'comprometido')],
    ['NC emitida', soma(linhas, 'nc_emitida')], ['Vencido e revertido', soma(linhas, 'revertido')],
  ]
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {itens.map(([r, v]) => (
        <div key={r} className="rounded-md bg-superficie-2 p-3"><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>{r}</Termo></dt><dd className="num text-[20px] font-semibold">{brl(v)}</dd></div>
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
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (l) => l.cliente, cell: ({ row: { original: l } }) => <span><b>{l.cliente}</b><span className="num block text-[12px] text-tinta-3">{l.cliente_codigo} · {l.verba_codigo}</span></span> },
    { id: 'tri', header: 'Trimestre', accessorKey: 'trimestre', exportar: (l) => l.trimestre, cell: ({ getValue }) => nomeTrimestre(getValue() as string) },
    { id: 'saldo', header: 'Saldo gerado', accessorFn: (l) => Number(l.saldo), alinhar: 'direita', exportar: (l) => l.saldo, cell: ({ row: { original: l } }) => <span>{brl(l.saldo)}<span className="block text-[12px] text-tinta-3">{pct(l.pct, 1)} de {brl(l.faturado)}</span></span> },
    { id: 'disp', header: 'Disponível', accessorFn: (l) => Number(l.disponivel), alinhar: 'direita', exportar: (l) => l.disponivel, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'comp', header: 'Comprometido', accessorFn: (l) => Number(l.comprometido), alinhar: 'direita', exportar: (l) => l.comprometido, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'validade', header: 'Validade', accessorKey: 'validade', exportar: (l) => l.validade ?? '', cell: ({ row: { original: l } }) => <span className="num">{data(l.validade)}{l.dias_para_vencer !== null && <span className="block text-[12px] text-tinta-3">{inteiroBR(l.dias_para_vencer)} dias</span>}</span> },
  ], [])
  if (q.error) return <Erro mensagem={(q.error as Error).message} aoTentarDeNovo={() => void q.refetch()} />
  if (!q.data) return <Carregando />
  if (q.data.length === 0) return null
  const contrato = q.data[0]
  return (
    <Cartao rotulo="Contratos de Co-Op e Display">
      <CabecalhoCartao titulo="Contratos de Co-Op e Display" contexto={CTX} sub={`Contrato ${contrato.campanha_codigo}${contrato.id_operacoes ? ` · ID ${contrato.id_operacoes}` : ''} · ao bater a meta do trimestre, ${pct(contrato.pct, 1)} do faturado vira saldo de marketing e imagem, válido por 3 meses`} />
      <Resumo linhas={q.data} />
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-[14px]" aria-label="Contratos por trimestre">
          <thead><tr className="text-left text-[13px] text-tinta-3">
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX}>Trimestre</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Bateram a meta</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Saldo gerado</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>NC emitida</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Revertido</Termo></th>
            <th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX}>Disponível</Termo></th>
          </tr></thead>
          <tbody>{porTrimestre.map(([t, l]) => (
            <tr key={t}>
              <td className="border-b border-linha py-2.5">{nomeTrimestre(t)}{l.every((x) => x.status === 'em_apuracao') && <span className="ml-2"><StatusBadge tom="neutro" contexto={CTX}>Em apuração</StatusBadge></span>}</td>
              <td className="num border-b border-linha px-3 py-2.5 text-right">{l.filter((x) => x.atingiu).length} de {l.length}</td>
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
          <Dica texto={explicar('Clientes com saldo', CTX)}><h3 className="mb-3 text-[15px]">{comSaldo.length} {comSaldo.length === 1 ? 'cliente com saldo de contrato para usar' : 'clientes com saldo de contrato para usar'}</h3></Dica>
          <TabelaDados dados={comSaldo} colunas={colunas} contexto={CTX} rotulo="Saldo de contrato por cliente" arquivo="contratos-saldo" porPagina={8} ordemInicial={[{ id: 'disp', desc: true }]} />
        </div>
      )}
      <div className="mt-3"><Nota>O vendedor cria a ação de Co-Op ou Display dentro do saldo, sem aprovação de pagamento; a ação herda o ID do contrato e sai em NC depois da evidência validada. Saldo não usado no prazo vence e reverte a provisão.</Nota></div>
    </Cartao>
  )
}

/** Cliente 360: o contrato do cliente, trimestre a trimestre. */
export function ContratoCliente({ clienteId, criarAcao }: { clienteId: number; criarAcao?: boolean }) {
  const q = useContratos(clienteId)
  if (q.error) return <Erro mensagem={(q.error as Error).message} aoTentarDeNovo={() => void q.refetch()} />
  if (!q.data) return <Carregando />
  if (q.data.length === 0) return <EstadoVazio titulo="Cliente sem contrato de Co-Op e Display." />
  const linhas = q.data.slice(0, 6)
  const c = q.data[0]
  const comSaldo = q.data.find((l) => Number(l.disponivel) > 0 && l.verba_codigo)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-tinta-2">Contrato {c.campanha_codigo}{c.id_operacoes ? ` (ID ${c.id_operacoes})` : ''}: {pct(c.pct, 1)} do faturado do trimestre ao bater a meta; saldo válido por 3 meses depois do fim do trimestre.</p>
      <Resumo linhas={q.data} />
      <div className="overflow-x-auto">
        <table className="w-full text-[14px]" aria-label="Contrato do cliente por trimestre">
          <thead><tr className="text-left text-[13px] text-tinta-3">
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX}>Trimestre</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Realizado / meta</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Saldo</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 text-right font-medium"><Termo contexto={CTX}>Disponível</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-2 font-medium"><Termo contexto={CTX}>Validade</Termo></th>
            <th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX}>Situação</Termo></th>
          </tr></thead>
          <tbody>{linhas.map((l) => {
            const st = STATUS_CONTRATO[l.status] ?? { rotulo: l.status, tom: 'neutro' as const }
            return (
              <tr key={l.trimestre}>
                <td className="border-b border-linha py-2.5">{nomeTrimestre(l.trimestre)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{litros(l.realizado_litros)} / {litros(l.meta_litros)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(l.saldo)}</td>
                <td className="num border-b border-linha px-3 py-2.5 text-right">{brl(l.disponivel)}</td>
                <td className="num border-b border-linha px-3 py-2.5">{l.validade ? data(l.validade) : 'n/d'}</td>
                <td className="border-b border-linha py-2.5"><StatusBadge tom={st.tom} contexto={CTX}>{st.rotulo}</StatusBadge></td>
              </tr>
            )
          })}</tbody>
        </table>
      </div>
      {criarAcao && comSaldo && <LinkAcento para={`/verbas/acoes/nova?verba=${comSaldo.verba_codigo}`}>Criar ação no saldo do contrato ({brl(comSaldo.disponivel)})</LinkAcento>}
    </div>
  )
}
