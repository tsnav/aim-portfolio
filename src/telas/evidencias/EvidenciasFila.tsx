/**
 * Central de Evidências · fila (6.24): "Que evidência analiso primeiro e onde há risco?".
 * P1: a suspeita por geotag (foto longe da loja) aparece só para os perfis de controle; para os demais ela
 * conta como "Em análise", sem texto, ícone nem contagem do sinal.
 */
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Abas, BadgePrazo, BarraComMarcos, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Chip, ComoCalculamos, EstadoVazio, Erro,
  GradeKpis, KpiCard, LinkAcento, Nota, StatusBadge, TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import {
  META_ACEITE_1O_ENVIO, NOTA, QUEM_ENVIA, RAIO_GEOTAG_KM, RISCO, STATUS_EV, statusVisivel, suspeitaSoGeotag, useFilaEvidencias,
  useResumoEvidencias, useSuspeitas, veGeotagEvidencia, type EvidenciaLinha, type Situacao,
} from '@/dados/evidencias'
import { brl, data, inteiroBR, pct } from '@/lib/formato'
import { explicar } from '@/lib/glossario'
import { NOME_PAPEL } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { FotoEvidencia } from './FotoEvidencia'
import { faixaRisco, prazoEvidencia } from './regras'

const SITUACOES: { chave: Situacao; rotulo: string }[] = [
  { chave: 'analise', rotulo: 'Em análise' },
  { chave: 'ajuste', rotulo: 'Aguardando o parceiro' },
  { chave: 'aceitas', rotulo: 'Aceitas em 30 dias' },
  { chave: 'recusadas', rotulo: 'Recusadas em 30 dias' },
]

function km(v: number | null): string {
  return v === null ? 'n/d' : `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

function Suspeitas({ controle }: { controle: boolean }) {
  const q = useSuspeitas()
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  // sem perfil de controle, a suspeita só de geotag não aparece aqui
  const lista = (q.data ?? []).filter(({ suspeita }) => controle || !suspeitaSoGeotag(suspeita))
  if (lista.length === 0) return null
  const geotag = lista.filter(({ suspeita }) => suspeitaSoGeotag(suspeita)).length
  const titulo = geotag === 0
    ? (lista.length === 1 ? 'A mesma foto foi usada em duas ações de clientes diferentes' : `${lista.length} fotos usadas em mais de uma ação`)
    : `${lista.length} ${lista.length === 1 ? 'evidência suspeita' : 'evidências suspeitas'}: ${lista.length - geotag} por foto repetida e ${geotag} por foto longe da loja`
  return (
    <Cartao rotulo="Suspeitas de duplicidade" className="ring-1 ring-critico-bg">
      <CabecalhoCartao titulo={titulo} dica={explicar(controle ? 'Cartão de suspeitas (controle)' : 'Cartão de suspeitas', 'claims-evidencia')}
        sub={controle ? `Mesma assinatura de imagem em outra ação, ou geotag a mais de ${RAIO_GEOTAG_KM} km da loja. O valor da ação fica retido até a decisão do Controller.`
          : 'Suspeitas de duplicidade: mesma assinatura de imagem. O valor da ação fica retido até a decisão do Controller.'} />
      <ul className="flex flex-col gap-4">
        {lista.map(({ suspeita: s, gemea: g }) => (
          <li key={s.id} className="grid gap-4 rounded-md bg-superficie-2 p-4 md:grid-cols-[1fr_1fr_auto] md:items-center">
            {[s, g].map((e, i) => e ? (
              <div key={e.id} className="flex items-center gap-3">
                <div className="w-28 flex-none"><FotoEvidencia id={e.id} item={e.item} enviadoPor={e.enviado_por} caminho={null} hash={e.hash_imagem} rotulo={`Foto da ${e.acao_codigo}`} semLegenda /></div>
                <div className="min-w-0 text-[14px]">
                  <b className="block">{e.cliente}</b>
                  <span className="num block text-[13px] text-tinta-2">{e.acao_codigo} · loja em {e.cidade_loja}{controle && e.cidade_foto ? ` · foto em ${e.cidade_foto}` : ''}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge tom={STATUS_EV[e.status]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[e.status]?.rotulo ?? e.status}</StatusBadge>
                    <Dica texto={explicar('Nota', 'claims-evidencia-gemea')}><span className="num text-[13px] text-tinta-2">nota {e.nota_conformidade ?? 'n/d'}/100</span></Dica>
                  </span>
                </div>
              </div>
            ) : suspeitaSoGeotag(s)
              ? <p key={`geo-${i}`} className="text-[13px]"><b><Termo contexto="claims-evidencia">Foto longe da loja</Termo>:</b> tirada em {s.cidade_foto ?? 'n/d'}, a {km(s.distancia_km)} da loja em {s.cidade_loja}.</p>
              : <p key={`sem-${i}`} className="text-[13px] text-tinta-2">A outra ação está fora da sua carteira.</p>)}
            <div className="flex flex-col items-start gap-1 md:items-end">
              <Dica texto={explicar('Valor retido', 'claims-evidencia')}><span className="num text-[13px] font-semibold text-critico">{brl(s.valor_retido)} retidos</span></Dica>
              <LinkAcento para={`/evidencias/${s.id}`}>Analisar</LinkAcento>
            </div>
          </li>
        ))}
      </ul>
    </Cartao>
  )
}

export default function EvidenciasFila() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const situacao = (params.get('situacao') as Situacao | null) ?? 'analise'
  const tipo = params.get('tipo')
  const risco = params.get('risco')
  const quem = params.get('quem')
  const status = params.get('status')
  const minhas = params.get('minhas') === '1'
  const resumo = useResumoEvidencias()
  const fila = useFilaEvidencias(situacao)
  const suspeitas = useSuspeitas()
  const controle = veGeotagEvidencia(perfil.papel)

  function mudar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (!valor || p.get(chave) === valor) p.delete(chave); else p.set(chave, valor)
    setParams(p, { replace: true })
  }

  const colunas = useMemo<Coluna<EvidenciaLinha>[]>(() => [
    { id: 'foto', header: '', enableSorting: false, cell: ({ row: { original: e } }) => <FotoEvidencia id={e.id} item={e.item} enviadoPor={e.enviado_por} caminho={null} hash={e.hash_imagem} rotulo={e.item} pequena /> },
    { id: 'item', header: 'Item', accessorKey: 'item', exportar: (e) => e.item, cell: ({ row: { original: e } }) => (
      <span className="block"><b className="block">{e.item}</b><span className="text-[12px] text-tinta-3">{QUEM_ENVIA[e.enviado_por]} · {e.tipo_nome}</span></span>) },
    { id: 'cliente', header: 'Cliente e ação', accessorFn: (e) => `${e.cliente} ${e.acao_codigo}`, exportar: (e) => `${e.cliente} · ${e.acao_codigo}`,
      cell: ({ row: { original: e } }) => <span className="block">{e.cliente}<span className="num block text-[12px] text-tinta-3">{e.acao_codigo}</span></span> },
    { id: 'nota', header: 'Nota', accessorFn: (e) => e.nota_conformidade ?? -1, alinhar: 'direita', exportar: (e) => e.nota_conformidade ?? '', cell: ({ row: { original: e } }) => {
      const r = faixaRisco(e.nota_conformidade)
      return r ? <span className="inline-flex flex-col items-end gap-1"><span className="num">{e.nota_conformidade}</span><StatusBadge tom={RISCO[r].tom} contexto="claims-evidencia-risco">{RISCO[r].rotulo}</StatusBadge></span> : <span className="text-tinta-3">n/d</span>
    } },
    { id: 'valor', header: 'Valor', accessorFn: (e) => Number(e.valor), alinhar: 'direita', exportar: (e) => e.valor, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'situacao', header: 'Situação', accessorFn: (e) => statusVisivel(e, controle), cell: ({ row: { original: e } }) => {
      const st = statusVisivel(e, controle)
      return <StatusBadge tom={STATUS_EV[st]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[st]?.rotulo ?? st}</StatusBadge>
    } },
    { id: 'prazo', header: 'Prazo', accessorFn: (e) => e.prazo_analise ?? e.prazo_parceiro ?? e.decidida_em ?? '', exportar: (e) => e.prazo_analise ?? e.prazo_parceiro ?? '', cell: ({ row: { original: e } }) =>
      (['enviada', 'suspeita', 'ajuste'].includes(e.status) ? <BadgePrazo {...prazoEvidencia(e)} /> : <span className="num text-tinta-2">{data(e.decidida_em)}</span>) },
  ], [controle])

  if (resumo.error) return <Erro mensagem={(resumo.error as Error).message} />
  const r = resumo.data
  const linhas = (fila.data ?? []).filter((e) => (!tipo || e.tipo_verba === tipo) && (!risco || faixaRisco(e.nota_conformidade) === risco)
    && (!quem || e.enviado_por === quem) && (!status || statusVisivel(e, controle) === status) && (!minhas || e.pode_decidir))
  const tipos = [...new Map((fila.data ?? []).map((e) => [e.tipo_verba, e.tipo_nome])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const decido = (fila.data ?? []).some((e) => e.pode_decidir)
  const aceite = r && r.decididas_ano > 0 ? r.aceitas_1o_envio / r.decididas_ano : 0
  // sem perfil de controle, a suspeita só de geotag não entra na contagem nem no valor retido
  const soGeotag = (suspeitas.data ?? []).map((x) => x.suspeita).filter(suspeitaSoGeotag)
  const nSuspeitas = r ? (controle ? r.suspeitas : r.suspeitas - soGeotag.length) : 0
  const retido = r ? (controle ? r.retido : r.retido - soGeotag.reduce((t, x) => t + Number(x.valor_retido), 0)) : 0
  const papeisQueDecidem = ['trade', 'gerente', 'operacoes', 'supply', 'controller']
  const decisoresComuns = ['trade', 'gerente', 'operacoes', 'supply'].map((p) => NOME_PAPEL[p]).join(', ')

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Evidências' }]} />
      <CabecalhoPagina titulo={<Termo contexto="claims-evidencia">Central de Evidências</Termo>} pergunta="Que evidência analiso primeiro e onde há risco?" />
      {!r ? <Carregando /> : (
        <GradeKpis>
          <KpiCard rotulo="Em análise" contexto="claims-evidencia" valor={inteiroBR(r.em_analise)} para="/evidencias" comparacao={`${inteiroBR(r.em_ajuste)} aguardando o parceiro refazer`} />
          <KpiCard rotulo="Fora do prazo de análise" contexto="claims-evidencia" valor={inteiroBR(r.fora_prazo)} comparacao="prazo: 5 dias úteis; suspeita, 10" rodapeTom={r.fora_prazo > 0 ? 'critico' : undefined} />
          <KpiCard rotulo={controle ? 'Suspeitas' : 'Suspeitas de duplicidade'} contexto="claims-evidencia" valor={inteiroBR(nSuspeitas)} para="/evidencias?status=suspeita"
            comparacao={nSuspeitas > 0 ? `${controle && soGeotag.length > 0 ? `${soGeotag.length} por geotag; ` : ''}quem decide: ${NOME_PAPEL.controller}` : 'nenhuma agora'} rodapeTom={nSuspeitas > 0 ? 'critico' : undefined} />
          <KpiCard rotulo="Valor retido" contexto="claims-evidencia" valor={brl(retido)} destaque comparacao="100% do valor das ações com suspeita" />
        </GradeKpis>
      )}

      {r && (
        <Cartao rotulo="Aceite no primeiro envio">
          <CabecalhoCartao dica={explicar('Aceite no 1º envio', 'claims-evidencia-aceite')} titulo={`${pct(aceite)} das evidências são aceitas no 1º envio, ${aceite >= META_ACEITE_1O_ENVIO ? 'acima' : 'abaixo'} da meta de ${pct(META_ACEITE_1O_ENVIO)}`}
            sub={`${inteiroBR(r.aceitas_1o_envio)} de ${inteiroBR(r.decididas_ano)} itens enviados por clientes e vendedores e decididos em 2026; ${inteiroBR(r.recusadas_ano)} recusados no ano`} />
          <VerComoTabela tabela={<TabelaSimples contexto="claims-evidencia-aceite" cabecalho={['Indicador', 'Valor']} linhas={[
            ['Aceitas no 1º envio', inteiroBR(r.aceitas_1o_envio)], ['Decididas no ano', inteiroBR(r.decididas_ano)],
            ['Aceite no 1º envio', pct(aceite, 1)], ['Meta', pct(META_ACEITE_1O_ENVIO)]]} />}>
            <Dica texto={explicar('Aceite no 1º envio', 'claims-evidencia-aceite')}><div className="pt-4"><BarraComMarcos valor={aceite} maximo={1} rotulo={`Aceite no 1º envio: ${pct(aceite, 1)}; meta ${pct(META_ACEITE_1O_ENVIO)}`}
              marcos={[{ valor: META_ACEITE_1O_ENVIO, rotulo: `meta ${pct(META_ACEITE_1O_ENVIO)}` }]} escala={['0%', '50%', '100%']} /></div></Dica>
          </VerComoTabela>
        </Cartao>
      )}

      <Suspeitas controle={controle} />

      <Cartao rotulo="Fila de evidências">
        <Abas rotulo="Situação" itens={SITUACOES.map((s) => ({
          rotulo: s.rotulo, ativo: situacao === s.chave,
          contador: s.chave === 'analise' ? r?.em_analise : s.chave === 'ajuste' ? r?.em_ajuste : undefined,
          aoClicar: () => { const p = new URLSearchParams(); if (s.chave !== 'analise') p.set('situacao', s.chave); setParams(p, { replace: true }) },
        }))} />
        <div className="my-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">Tipo de verba</Termo>
              <select value={tipo ?? ''} onChange={(e) => mudar('tipo', e.target.value || null)}
                className="h-8 rounded-sm bg-superficie px-2 text-[13px] text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
                <option value="">Todos</option>
                {tipos.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
            </label>
            {decido && <Chip ativo={minhas} aoClicar={() => mudar('minhas', '1')}><Termo dica={explicar('Só as que eu decido', 'claims-evidencia')}>Só as que eu decido ({NOME_PAPEL[perfil.papel]})</Termo></Chip>}
            {situacao === 'analise' && <Chip ativo={status === 'suspeita'} aoClicar={() => mudar('status', 'suspeita')}><Termo contexto="claims-evidencia">Só suspeitas</Termo></Chip>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">Risco pela nota</Termo>:</span>
            <Chip ativo={risco === 'risco'} aoClicar={() => mudar('risco', 'risco')}><Termo dica={explicar('Risco', 'claims-evidencia-risco')}>abaixo de 50</Termo></Chip>
            <Chip ativo={risco === 'revisao'} aoClicar={() => mudar('risco', 'revisao')}><Termo dica={explicar('Revisar', 'claims-evidencia-risco')}>50 a 79</Termo></Chip>
            <Chip ativo={risco === 'conforme'} aoClicar={() => mudar('risco', 'conforme')}><Termo dica={explicar('Conforme', 'claims-evidencia-risco')}>80 ou mais</Termo></Chip>
            <span className="ml-2 text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">Quem envia</Termo>:</span>
            {(['C', 'V', 'S'] as const).map((c) => <Chip key={c} ativo={quem === c} aoClicar={() => mudar('quem', c)}><Termo contexto="claims-evidencia-quem">{QUEM_ENVIA[c]}</Termo></Chip>)}
          </div>
        </div>
        {fila.error ? <Erro mensagem={(fila.error as Error).message} /> : !fila.data ? <Carregando /> : (
          <TabelaDados dados={linhas} colunas={colunas} rotulo="Evidências" contexto="claims-evidencia" arquivo="evidencias" placeholderBusca="Buscar item, ação ou cliente"
            ordemInicial={situacao === 'analise' || situacao === 'ajuste' ? [{ id: 'prazo', desc: false }] : [{ id: 'prazo', desc: true }]}
            linhaDestacada={(e) => statusVisivel(e, controle) === 'suspeita'} aoClicarLinha={(e) => navegar(`/evidencias/${e.id}`)}
            vazio={<EstadoVazio titulo="Nenhuma evidência esperando você" texto="Quando um cliente ou vendedor enviar uma evidência que você decide, ela aparece aqui." />} />
        )}
        <div className="mt-4 flex flex-col gap-3">
          <ComoCalculamos titulo="Como calculamos a nota de conformidade">
            <p>A nota vai de 0 a 100 e soma quatro partes:</p>
            <p>Imagem inédita: até {NOTA.pesos.imagem} pontos (zero se a mesma imagem já foi usada em outra ação).</p>
            <p>{controle ? 'Local confere com a loja' : 'Outras conferências'}: até {NOTA.pesos.local} pontos{controle ? ' (foto tirada na loja; só os perfis de controle veem esta parte)' : ''}.</p>
            <p>Data dentro do período da ação: até {NOTA.pesos.data} pontos.</p>
            <p>Itens do checklist visíveis: até {NOTA.pesos.checklist} pontos (produto exposto {NOTA.checklist.produto}, material de ponto de venda {NOTA.checklist.material}, loja identificável {NOTA.checklist.loja}).</p>
            <p>Faixas: {NOTA.conforme} ou mais, conforme; {NOTA.revisao} a {NOTA.conforme - 1}, revisar com atenção; abaixo de {NOTA.revisao}, risco.</p>
            <p>Prazo de análise: 5 dias úteis do envio (suspeita: 10), sem fins de semana e feriados nacionais.</p>
          </ComoCalculamos>
          <Nota>
            {papeisQueDecidem.includes(perfil.papel)
              ? `Você decide as evidências dos tipos que aprova. Suspeitas são decididas por ${NOME_PAPEL.controller}.`
              : perfil.papel === 'vendedor' ? 'Você acompanha as evidências dos seus clientes e cobra quem precisa refazer.' : `Você acompanha a fila. Quem decide: ${decisoresComuns}; nas suspeitas de duplicidade, ${NOME_PAPEL.controller}.`}
          </Nota>
        </div>
      </Cartao>
    </>
  )
}
