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

const SEGMENTOS = ['PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'COPPER']

function statusCliente(c: ClienteLinha) {
  if (c.status_segmento === 'Em risco') return <StatusBadge tom="atencao" contexto={CONTEXTO}>Em risco</StatusBadge>
  if (c.perto_de_subir) return <StatusBadge tom="ok" contexto={CONTEXTO}>Perto de subir</StatusBadge>
  if (c.status_segmento === 'Travado por adimplência') return <StatusBadge tom="critico" contexto={CONTEXTO}>Subida travada (título vencido)</StatusBadge>
  return <span className="text-[13px] text-tinta-3">{c.status_segmento}</span>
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
    { id: 'cliente', header: 'Cliente', accessorFn: (c) => `${c.nome_fantasia} ${c.codigo}`, exportar: (c) => c.nome_fantasia,
      cell: ({ row: { original: c } }) => <span className="block min-w-[200px]"><b className="font-semibold">{c.nome_fantasia}</b><span className="num block text-[12px] text-tinta-3">{c.codigo} · {c.cidade}/{c.uf}</span></span> },
    { id: 'grupo', header: 'Grupo econômico', accessorKey: 'grupo_economico', exportar: (c) => c.grupo_economico },
    { id: 'canal', header: 'Canal', accessorKey: 'canal', exportar: (c) => c.canal },
    { id: 'segmento', header: 'Segmento', accessorFn: (c) => SEGMENTOS.indexOf(c.segmento), exportar: (c) => c.segmento, cell: ({ row: { original: c } }) => <SeloComDica codigo={c.segmento} /> },
    { id: 'mm3', header: 'MM3 (L)', accessorFn: (c) => Number(c.mm3), alinhar: 'direita', exportar: (c) => c.mm3, cell: ({ getValue }) => inteiroBR(getValue() as number) },
    { id: 'falta', header: 'Para subir', accessorFn: (c) => (c.piso_proximo ? Number(c.faltam_mm3) / Number(c.piso_proximo) : 9), alinhar: 'direita',
      cell: ({ row: { original: c } }) => (c.piso_proximo ? <span title={`faltam ${inteiroBR(c.faltam_mm3)} L na MM3`}>{pct(Number(c.faltam_mm3) / Number(c.piso_proximo))}</span> : <span className="text-tinta-3">topo</span>) },
    { id: 'verba', header: 'Verba disponível', accessorFn: (c) => Number(c.verba_disponivel), alinhar: 'direita', exportar: (c) => c.verba_disponivel, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'maquina', header: 'Máquina', accessorFn: (c) => (c.flag_tinting ? 'sim' : 'não'), exportar: (c) => (c.flag_tinting ? 'sim' : 'não') },
    { id: 'vendedor', header: 'Vendedor', accessorKey: 'vendedor', exportar: (c) => c.vendedor },
    { id: 'status', header: 'Status', accessorKey: 'status_segmento', cell: ({ row: { original: c } }) => statusCliente(c) },
  ], [])

  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  const todos = q.data ?? []
  const regioes = [...new Set(todos.map((c) => c.regiao))].sort()
  const nPerto = todos.filter((c) => c.perto_de_subir).length
  const nRisco = todos.filter((c) => c.status_segmento === 'Em risco').length
  const titulo = status === 'perto' ? `${linhas.length} clientes a menos de 15% de subir de segmento`
    : status === 'risco' ? `${linhas.length} clientes "Em risco" de descer de segmento` : `${linhas.length} clientes`

  return (
    <>
      <CabecalhoPagina titulo="Clientes" pergunta="Achar um cliente e ver de cara onde ele está."
        extra={perfil.papel === 'vendedor' ? <p className="mt-1 text-[13px] text-tinta-3">Sua carteira: {todos.length} clientes.</p> : perfil.papel === 'gerente' ? <p className="mt-1 text-[13px] text-tinta-3">Região {perfil.regiaoNome}: {todos.length} clientes.</p> : undefined} />
      <Cartao rotulo="Lista de clientes">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Chip ativo={status === 'perto'} aoClicar={() => alternar('status', 'perto')}>Perto de subir <span className="num">{nPerto}</span></Chip>
          <Chip ativo={status === 'risco'} aoClicar={() => alternar('status', 'risco')}>Em risco <span className="num">{nRisco}</span></Chip>
          <Chip ativo={maquina} aoClicar={() => alternar('maquina', '1')}>Com máquina</Chip>
          <span aria-hidden className="mx-1 h-5 w-px bg-linha" />
          {SEGMENTOS.map((s) => <Chip key={s} ativo={segmento === s} aoClicar={() => alternar('segmento', s)}><SeloSegmento codigo={s} /></Chip>)}
          {regioes.length > 1 && (
            <label className="ml-auto flex items-center gap-2 text-[13px] text-tinta-2"><Termo contexto={CONTEXTO}>Região</Termo>
              <select value={regiao ?? ''} onChange={(e) => { const p = new URLSearchParams(params); if (e.target.value) p.set('regiao', e.target.value); else p.delete('regiao'); setParams(p, { replace: true }) }}
                className="h-8 rounded-sm bg-superficie px-2 text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
                <option value="">Todas</option>{regioes.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          )}
          {(status || segmento || regiao || maquina) && <button type="button" className="link-acento" onClick={() => setParams({}, { replace: true })}>Limpar filtros</button>}
        </div>
        <Dica texto={explicar('Lista de clientes', CONTEXTO)}><h2 className="mb-3 text-[16px]">{titulo}</h2></Dica>
        {q.isLoading ? <Carregando /> : (
          <TabelaDados dados={linhas} colunas={colunas} contexto={CONTEXTO} rotulo="Clientes" placeholderBusca="Buscar por nome, código ou grupo econômico" arquivo="clientes"
            aoClicarLinha={(c) => navegar(`/clientes/${c.codigo}`)} ordemInicial={status === 'perto' ? [{ id: 'falta', desc: false }] : [{ id: 'mm3', desc: true }]} />
        )}
      </Cartao>
    </>
  )
}
