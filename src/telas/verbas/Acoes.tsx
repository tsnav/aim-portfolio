/** Verbas · Ações (6.11): "Onde as ações estão paradas?". Kanban (dnd-kit) alternável para tabela. */
import { useMemo, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type Announcements, type DragEndEvent,
} from '@dnd-kit/core'
import { AlertTriangle, GripVertical, Plus } from 'lucide-react'
import { BotaoLink, CabecalhoPagina, Cartao, Carregando, Chip, Erro, StatusBadge, cx } from '@/componentes/base'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useAcoesAbertas, useConsulta, useMutacaoInvalida, type AcaoLinha } from '@/dados/consulta'
import { STATUS_ACAO } from '@/dados/acao'
import { supabase, exigir } from '@/lib/supabase'
import { brl, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { NOME_PAPEL, criaAcao } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { useAviso } from '@/shell/aviso'

const COLUNAS: { id: string; titulo: string; status: string[] }[] = [
  { id: 'rascunho', titulo: 'Rascunho', status: ['rascunho'] },
  { id: 'aprovacao', titulo: 'Em aprovação', status: ['em_aprovacao'] },
  { id: 'execucao', titulo: 'Em execução', status: ['aprovada', 'bloqueada_validade'] },
  { id: 'evidencia', titulo: 'Aguardando evidência', status: ['aguardando_evidencia', 'evidencia_em_analise', 'em_auditoria', 'evidencia_vencida'] },
  { id: 'liberada', titulo: 'Liberada', status: ['liberada'] },
  { id: 'extraida', titulo: 'Extraída', status: ['extraida'] },
  { id: 'nc', titulo: 'NC emitida', status: ['nc_emitida', 'roi_em_apuracao'] },
  { id: 'roi', titulo: 'ROI fechado', status: ['roi_fechado'] },
]
const PARADA_DIAS = 7

const nomeColuna = (id: string | number | undefined) => COLUNAS.find((c) => c.id === id)?.titulo ?? 'fora das colunas'

/** Anúncios do arraste em português (leitor de tela). */
const ANUNCIOS: Announcements = {
  onDragStart: ({ active }) => `Ação ${active.id} pega. Use as setas para escolher a coluna, Espaço para soltar, Esc para cancelar.`,
  onDragOver: ({ active, over }) => (over ? `Ação ${active.id} sobre a coluna ${nomeColuna(over.id)}.` : `Ação ${active.id} fora das colunas.`),
  onDragEnd: ({ active, over }) => (over ? `Ação ${active.id} solta na coluna ${nomeColuna(over.id)}.` : `Ação ${active.id} solta fora das colunas.`),
  onDragCancel: ({ active }) => `Arraste cancelado. Ação ${active.id} voltou ao lugar.`,
}
const INSTRUCOES = {
  draggable: 'Para mover, pressione Espaço ou Enter, use as setas para escolher a coluna e pressione Espaço de novo para soltar. Esc cancela.',
}

function Cartaozinho({ a }: { a: AcaoLinha }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({ id: a.codigo, data: { a } })
  const dias = diasEntre(a.desde, HOJE)
  const estilo = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  return (
    // O cartão recebe o arraste do mouse; o teclado usa a alça (botão próprio), sem botão com link dentro
    <div ref={setNodeRef} style={estilo} {...listeners}
      className={cx('relative rounded-md bg-superficie p-3 pr-8 text-[13px] shadow-cartao', isDragging && 'z-10 shadow-hover')}>
      <button type="button" ref={setActivatorNodeRef} {...attributes} aria-roledescription="alça de arraste" aria-label={`Mover ${a.codigo}, ${a.cliente}`}
        className="absolute right-1.5 top-1.5 grid h-7 w-6 cursor-grab place-items-center rounded-sm text-tinta-3 hover:bg-superficie-2 hover:text-tinta focus-visible:outline focus-visible:outline-2 focus-visible:outline-acento">
        <GripVertical aria-hidden className="h-4 w-4" />
      </button>
      <Dica texto={explicar('Código da ação', 'acoes')}><Link to={`/verbas/acoes/${a.codigo}`} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="num font-semibold hover:underline">{a.codigo}</Link></Dica>
      <span className="text-tinta-2"> · {a.tipo_nome}</span>
      <Dica texto={explicar('Cliente da ação', 'acoes')}><p className="mt-1 font-medium">{a.cliente}</p></Dica>
      <Dica texto={explicar('Valor e dias', 'acoes')}><p className="num mt-1 flex items-center gap-1.5 text-tinta-2">
        {brl(a.valor)} · {dias >= PARADA_DIAS && !['nc_emitida', 'roi_fechado'].includes(a.status)
          ? <span className="inline-flex items-center gap-1 font-semibold text-atencao"><AlertTriangle aria-hidden className="h-3 w-3" />{dias} dias parada</span> : `${dias} ${dias === 1 ? 'dia' : 'dias'}`}
      </p></Dica>
      {a.roi_real_liquido !== null && <Dica texto={explicar('ROI do cartão', 'acoes')}><p className={cx('num mt-1 font-semibold', Number(a.roi_real_liquido) < 0 ? 'text-critico' : 'text-tinta')}>ROI {pct(a.roi_real_liquido, 0, true)}</p></Dica>}
      {a.status === 'em_auditoria' && <div className="mt-1.5"><StatusBadge tom="critico" contexto="acoes">Em auditoria</StatusBadge></div>}
      {a.etapa_papel && <Dica texto={explicar('Etapa do cartão', 'acoes')}><p className="mt-1 text-[12px] text-tinta-3">com {NOME_PAPEL[a.etapa_papel]}</p></Dica>}
    </div>
  )
}

function Coluna({ id, titulo, n, children }: { id: string; titulo: string; n: number; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <section ref={setNodeRef} aria-label={`${titulo}, ${n} ações`} className={cx('flex w-[180px] flex-none flex-col gap-2 rounded-md bg-superficie-2 p-2', isOver && 'ring-2 ring-acento-medio')}>
      <h2 className="flex items-center justify-between px-1 text-[13px]"><Termo contexto="acoes-coluna">{titulo}</Termo><Dica texto={explicar('Contagem da coluna', 'acoes')}><span className="num rounded-full bg-superficie px-2 text-[12px] text-tinta-2">{n}</span></Dica></h2>
      <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">{children}</div>
    </section>
  )
}

export default function Acoes() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const avisar = useAviso()
  const [params, setParams] = useSearchParams()
  const vista = params.get('vista') === 'tabela' ? 'tabela' : 'kanban'
  const statusFiltro = params.get('status')
  const parada = params.get('parada') === '1'
  const abertas = useAcoesAbertas()
  const recentes = useConsulta(['acoes-recentes'], async () => {
    const [nc, roi] = await Promise.all([
      supabase.from('v_f4_acao').select('*').eq('status', 'nc_emitida').order('desde', { ascending: false }).limit(30),
      supabase.from('v_f4_acao').select('*').eq('status', 'roi_fechado').order('desde', { ascending: false }).limit(30),
    ])
    return [...exigir<AcaoLinha[]>(nc), ...exigir<AcaoLinha[]>(roi)]
  })
  const enviar = useMutacaoInvalida(async (codigo: string) => {
    const { data, error } = await supabase.rpc('fn_f4_enviar_acao', { p_codigo: codigo })
    if (error) throw new Error(error.message)
    return data as string
  })
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))

  const todas = useMemo(() => [...(abertas.data ?? []), ...(recentes.data ?? [])].filter((a) =>
    (!statusFiltro || a.status === statusFiltro) && (!parada || (diasEntre(a.desde, HOJE) > PARADA_DIAS && !['nc_emitida', 'roi_fechado'].includes(a.status)))),
  [abertas.data, recentes.data, statusFiltro, parada])

  const colunasTabela = useMemo<Coluna<AcaoLinha>[]>(() => [
    { id: 'codigo', header: 'Ação', accessorKey: 'codigo', exportar: (a) => a.codigo, cell: ({ row: { original: a } }) => <span><b className="num">{a.codigo}</b> {a.tipo_nome}</span> },
    { id: 'cliente', header: 'Cliente', accessorKey: 'cliente', exportar: (a) => a.cliente },
    { id: 'valor', header: 'Valor', accessorFn: (a) => Number(a.valor), alinhar: 'direita', exportar: (a) => a.valor, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'status', header: 'Situação', accessorKey: 'status', exportar: (a) => STATUS_ACAO[a.status]?.rotulo ?? a.status, cell: ({ row: { original: a } }) => <StatusBadge tom={STATUS_ACAO[a.status]?.tom ?? 'neutro'} contexto="acoes">{STATUS_ACAO[a.status]?.rotulo ?? a.status}</StatusBadge> },
    { id: 'etapa', header: 'Etapa', accessorFn: (a) => (a.etapa_papel ? NOME_PAPEL[a.etapa_papel] : ''), exportar: (a) => a.etapa_papel ?? '' },
    { id: 'dias', header: 'Dias no status', accessorFn: (a) => diasEntre(a.desde, HOJE), alinhar: 'direita' },
    { id: 'vendedor', header: 'Vendedor', accessorKey: 'vendedor', exportar: (a) => a.vendedor },
  ], [])

  async function soltar(e: DragEndEvent) {
    const a = e.active.data.current?.a as AcaoLinha | undefined
    const destino = e.over?.id as string | undefined
    if (!a || !destino) return
    const origem = COLUNAS.find((c) => c.status.includes(a.status))?.id
    if (origem === destino) return
    if (origem === 'rascunho' && destino === 'aprovacao' && criaAcao(perfil.papel)) {
      try {
        const novo = await enviar.mutateAsync(a.codigo)
        avisar(`${a.codigo} enviada para aprovação (${STATUS_ACAO[novo]?.rotulo ?? novo}).`)
      } catch (err) {
        avisar(err instanceof Error ? err.message : 'Não foi possível enviar.', { tom: 'erro' })
      }
      return
    }
    avisar(`Movimento não permitido: ${a.codigo} muda de etapa pela aprovação, pela evidência, pelo ID de Operações ou pela NC, não pelo quadro. Só Rascunho para Em aprovação (enviar) é feito aqui.`, { tom: 'erro' })
  }

  function alternar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (!valor || p.get(chave) === valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const erroAcoes = abertas.error ?? recentes.error
  if (erroAcoes) return <Erro mensagem={(erroAcoes as Error).message} />
  if (!abertas.data) return <Carregando />

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Ações' }]} />
      <CabecalhoPagina titulo="Ações" pergunta="Onde as ações estão paradas?"
        extra={<Dica texto={explicar('Resumo do quadro', 'acoes')}><p className="mt-1 text-[14px] font-medium">{todas.filter((a) => ['aguardando_evidencia', 'evidencia_em_analise', 'em_auditoria'].includes(a.status)).length} ações esperam evidência; {todas.filter((a) => diasEntre(a.desde, HOJE) > PARADA_DIAS && !['nc_emitida', 'roi_fechado'].includes(a.status)).length} estão paradas há mais de {PARADA_DIAS} dias.</p></Dica>}
        acoes={<>
          <Dica texto={explicar('Vista', 'acoes')}><div role="group" aria-label="Vista" className="flex rounded-sm bg-superficie-2 p-0.5">
            {(['kanban', 'tabela'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => alternar('vista', v === 'kanban' ? null : 'tabela')}
                className={cx('h-[30px] rounded-[5px] px-3 text-[13px] font-semibold', vista === v ? 'bg-superficie text-tinta shadow-cartao' : 'text-tinta-2')}>{v === 'kanban' ? 'Kanban' : 'Tabela'}</button>
            ))}
          </div></Dica>
          {criaAcao(perfil.papel) && <BotaoLink para="/verbas/acoes/nova" variante="primario" icone={<Plus aria-hidden className="h-4 w-4" />}>Criar ação</BotaoLink>}
        </>} />
      <div className="flex flex-wrap items-center gap-2">
        <Chip ativo={parada} aoClicar={() => alternar('parada', '1')}><Dica texto={explicar('Parada há mais de 7 dias', 'acoes')}><span>Parada há mais de {PARADA_DIAS} dias</span></Dica></Chip>
        <Chip ativo={statusFiltro === 'aguardando_evidencia'} aoClicar={() => alternar('status', 'aguardando_evidencia')}><Termo contexto="acoes-filtro">Aguardando evidência</Termo></Chip>
        <Chip ativo={statusFiltro === 'em_aprovacao'} aoClicar={() => alternar('status', 'em_aprovacao')}><Termo contexto="acoes-filtro">Em aprovação</Termo></Chip>
        {(parada || statusFiltro) && <button type="button" className="link-acento" onClick={() => setParams(vista === 'tabela' ? { vista: 'tabela' } : {}, { replace: true })}>Limpar filtros</button>}
        <Dica texto={explicar('Mais recentes', 'acoes')}><span className="ml-auto text-[12px] text-tinta-3">NC emitida e ROI fechado mostram as 30 mais recentes.</span></Dica>
      </div>
      {vista === 'kanban' ? (
        <DndContext sensors={sensores} onDragEnd={(e) => void soltar(e)} accessibility={{ announcements: ANUNCIOS, screenReaderInstructions: INSTRUCOES }}>
          <div className="-mx-2 flex gap-3 overflow-x-auto px-2 pb-3">
            {COLUNAS.map((c) => {
              const itens = todas.filter((a) => c.status.includes(a.status))
              return <Coluna key={c.id} id={c.id} titulo={c.titulo} n={itens.length}>{itens.slice(0, 40).map((a) => <Cartaozinho key={a.codigo} a={a} />)}</Coluna>
            })}
          </div>
        </DndContext>
      ) : (
        <Cartao rotulo="Tabela de ações">
          <TabelaDados dados={todas} colunas={colunasTabela} rotulo="Ações" arquivo="acoes" contexto="acoes" ordemInicial={[{ id: 'dias', desc: true }]} aoClicarLinha={(a) => navegar(`/verbas/acoes/${a.codigo}`)} />
        </Cartao>
      )}
    </>
  )
}
