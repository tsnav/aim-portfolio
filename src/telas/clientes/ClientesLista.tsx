/** Cliente 360 · Lista (6.3): "achar um cliente e ver de cara onde ele está". Vendedor só vê os seus (RLS). */
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CabecalhoPagina, Cartao, Carregando, Chip, Erro, SeloSegmento, StatusBadge } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { CONTEXTO, SeloComDica } from '@/componentes/politicaComum'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useClientes, type ClienteLinha } from '@/dados/consulta'
import { brl, inteiroBR, pct } from '@/lib/formato'
import { usePerfil } from '@/lib/sessao'
import { tr } from '@/lib/idioma'
import { traduzirRotulo } from '@/lib/dadosEn'

const SEGMENTOS = ['PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'COPPER']

function statusCliente(c: ClienteLinha) {
  if (c.status_segmento === 'Em risco') return <StatusBadge tom="atencao" contexto={CONTEXTO} dica={explicar('Em risco', CONTEXTO)}>{tr('Em risco', 'At risk')}</StatusBadge>
  if (c.perto_de_subir) return <StatusBadge tom="ok" contexto={CONTEXTO} dica={explicar('Perto de subir', CONTEXTO)}>{tr('Perto de subir', 'Close to moving up')}</StatusBadge>
  if (c.status_segmento === 'Travado por adimplência') return <StatusBadge tom="critico" contexto={CONTEXTO} dica={explicar('Subida travada (título vencido)', CONTEXTO)}>{tr('Subida travada (título vencido)', 'Move-up blocked (overdue invoice)')}</StatusBadge>
  return <span className="text-[13px] text-tinta-3">{traduzirRotulo(c.status_segmento)}</span>
}

export default function ClientesLista() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = useClientes()
  const status = params.get('status')
  const segmento = params.get('segmento')
  const regiao = params.get('regiao')
  const maquina = params.get('maquina') === '1'

  function alternar(chave: string, valor: string) {
    const p = new URLSearchParams(params)
    if (p.get(chave) === valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const linhas = useMemo(() => (q.data ?? []).filter((c) =>
    (!status || (status === 'perto' ? c.perto_de_subir : c.status_segmento === 'Em risco'))
    && (!segmento || c.segmento === segmento) && (!regiao || c.regiao === regiao) && (!maquina || c.flag_tinting)), [q.data, status, segmento, regiao, maquina])

  const colunas = useMemo<Coluna<ClienteLinha>[]>(() => [
    { id: 'cliente', header: tr('Cliente', 'Customer'), accessorFn: (c) => `${c.nome_fantasia} ${c.codigo}`, exportar: (c) => c.nome_fantasia,
      cell: ({ row: { original: c } }) => <span className="block min-w-[200px]"><b className="font-semibold">{c.nome_fantasia}</b><span className="num block text-[12px] text-tinta-3">{c.codigo} · {c.cidade}/{c.uf}</span></span> },
    { id: 'grupo', header: tr('Grupo econômico', 'Business group'), accessorKey: 'grupo_economico', exportar: (c) => c.grupo_economico },
    { id: 'canal', header: tr('Canal', 'Channel'), accessorKey: 'canal', exportar: (c) => c.canal },
    { id: 'segmento', header: tr('Segmento', 'Tier'), accessorFn: (c) => SEGMENTOS.indexOf(c.segmento), exportar: (c) => c.segmento, cell: ({ row: { original: c } }) => <SeloComDica codigo={c.segmento} /> },
    { id: 'mm3', header: tr('MM3 (L)', '3-month average (L)'), accessorFn: (c) => Number(c.mm3), alinhar: 'direita', exportar: (c) => c.mm3, cell: ({ getValue }) => inteiroBR(getValue() as number) },
    { id: 'falta', header: tr('Para subir', 'To move up'), accessorFn: (c) => (c.piso_proximo ? Number(c.faltam_mm3) / Number(c.piso_proximo) : 9), alinhar: 'direita',
      cell: ({ row: { original: c } }) => (c.piso_proximo ? <span title={tr(`faltam ${inteiroBR(c.faltam_mm3)} L na MM3`, `${inteiroBR(c.faltam_mm3)} L short on the 3-month average`)}>{pct(Number(c.faltam_mm3) / Number(c.piso_proximo))}</span> : <span className="text-tinta-3">{tr('topo', 'top')}</span>) },
    { id: 'verba', header: tr('Verba disponível', 'Available allowance'), accessorFn: (c) => Number(c.verba_disponivel), alinhar: 'direita', exportar: (c) => c.verba_disponivel, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'maquina', header: tr('Máquina', 'Tinting machine'), accessorFn: (c) => (c.flag_tinting ? tr('sim', 'yes') : tr('não', 'no')), exportar: (c) => (c.flag_tinting ? tr('sim', 'yes') : tr('não', 'no')) },
    { id: 'vendedor', header: tr('Vendedor', 'Sales rep'), accessorKey: 'vendedor', exportar: (c) => c.vendedor },
    { id: 'status', header: tr('Status', 'Status'), accessorKey: 'status_segmento', cell: ({ row: { original: c } }) => statusCliente(c) },
  ], [])

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  const todos = q.data ?? []
  const regioes = [...new Set(todos.map((c) => c.regiao))].sort()
  const nPerto = todos.filter((c) => c.perto_de_subir).length
  const nRisco = todos.filter((c) => c.status_segmento === 'Em risco').length
  const clientesEn = linhas.length === 1 ? 'customer' : 'customers'
  const titulo = status === 'perto' ? tr(`${linhas.length} clientes a menos de 15% de subir de segmento`, `${linhas.length} ${clientesEn} within 15% of moving up a tier`)
    : status === 'risco' ? tr(`${linhas.length} clientes "Em risco" de descer de segmento`, `${linhas.length} ${clientesEn} "At risk" of dropping a tier`)
      : tr(`${linhas.length} clientes`, `${linhas.length} ${clientesEn}`)

  return (
    <>
      <CabecalhoPagina titulo={tr('Clientes', 'Customers')} pergunta={tr('Achar um cliente e ver de cara onde ele está.', 'Find a customer and see where they stand at a glance.')}
        extra={perfil.papel === 'vendedor' ? <p className="mt-1 text-[13px] text-tinta-3">{tr(`Sua carteira: ${todos.length} clientes.`, `Your portfolio: ${todos.length} customers.`)}</p> : perfil.papel === 'gerente' ? <p className="mt-1 text-[13px] text-tinta-3">{tr(`Região ${perfil.regiaoNome}: ${todos.length} clientes.`, `Region ${perfil.regiaoNome}: ${todos.length} customers.`)}</p> : undefined} />
      <Cartao rotulo={tr('Lista de clientes', 'Customer list')}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Chip ativo={status === 'perto'} aoClicar={() => alternar('status', 'perto')}>{tr('Perto de subir', 'Close to moving up')} <span className="num">{nPerto}</span></Chip>
          <Chip ativo={status === 'risco'} aoClicar={() => alternar('status', 'risco')}>{tr('Em risco', 'At risk')} <span className="num">{nRisco}</span></Chip>
          <Chip ativo={maquina} aoClicar={() => alternar('maquina', '1')}>{tr('Com máquina', 'With tinting machine')}</Chip>
          <span aria-hidden className="mx-1 h-5 w-px bg-linha" />
          {SEGMENTOS.map((s) => <Chip key={s} ativo={segmento === s} aoClicar={() => alternar('segmento', s)}><SeloSegmento codigo={s} /></Chip>)}
          {regioes.length > 1 && (
            <label className="ml-auto flex items-center gap-2 text-[13px] text-tinta-2"><Termo contexto={CONTEXTO} dica={explicar('Região', CONTEXTO)}>{tr('Região', 'Region')}</Termo>
              <select value={regiao ?? ''} onChange={(e) => { const p = new URLSearchParams(params); if (e.target.value) p.set('regiao', e.target.value); else p.delete('regiao'); setParams(p, { replace: true }) }}
                className="h-8 rounded-sm bg-superficie px-2 text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
                <option value="">{tr('Todas', 'All')}</option>{regioes.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          )}
          {(status || segmento || regiao || maquina) && <button type="button" className="link-acento" onClick={() => setParams({}, { replace: true })}>{tr('Limpar filtros', 'Clear filters')}</button>}
        </div>
        <Dica texto={explicar('Lista de clientes', CONTEXTO)}><h2 className="mb-3 text-[16px]">{titulo}</h2></Dica>
        {q.isLoading ? <Carregando /> : (
          <TabelaDados dados={linhas} colunas={colunas} contexto={CONTEXTO} rotulo={tr('Clientes', 'Customers')} placeholderBusca={tr('Buscar por nome, código ou grupo econômico', 'Search by name, code or business group')} arquivo={tr('clientes', 'customers')}
            aoClicarLinha={(c) => navegar(`/clientes/${c.codigo}`)} ordemInicial={status === 'perto' ? [{ id: 'falta', desc: false }] : [{ id: 'mm3', desc: true }]} />
        )}
      </Cartao>
    </>
  )
}
