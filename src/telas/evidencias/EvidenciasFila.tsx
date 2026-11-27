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
import { EN, LOCALE, tr } from '@/lib/idioma'
import { NOME_PAPEL } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { FotoEvidencia } from './FotoEvidencia'
import { faixaRisco, prazoEvidencia } from './regras'

const SITUACOES: { chave: Situacao; rotulo: string }[] = [
  { chave: 'analise', rotulo: tr('Em análise', 'Under review') },
  { chave: 'ajuste', rotulo: tr('Aguardando o parceiro', 'Waiting on partner') },
  { chave: 'aceitas', rotulo: tr('Aceitas em 30 dias', 'Accepted (30 days)') },
  { chave: 'recusadas', rotulo: tr('Recusadas em 30 dias', 'Rejected (30 days)') },
]

function km(v: number | null): string {
  return v === null ? tr('n/d', 'n/a') : `${Number(v).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

function Suspeitas({ controle }: { controle: boolean }) {
  const q = useSuspeitas()
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  // sem perfil de controle, a suspeita só de geotag não aparece aqui
  const lista = (q.data ?? []).filter(({ suspeita }) => controle || !suspeitaSoGeotag(suspeita))
  if (lista.length === 0) return null
  const geotag = lista.filter(({ suspeita }) => suspeitaSoGeotag(suspeita)).length
  const titulo = geotag === 0
    ? (lista.length === 1
      ? tr('A mesma foto foi usada em duas ações de clientes diferentes', 'The same photo was used in two actions for different customers')
      : tr(`${lista.length} fotos usadas em mais de uma ação`, `${lista.length} photos used in more than one action`))
    : tr(`${lista.length} ${lista.length === 1 ? 'evidência suspeita' : 'evidências suspeitas'}: ${lista.length - geotag} por foto repetida e ${geotag} por foto longe da loja`,
      `${lista.length} suspicious evidence ${lista.length === 1 ? 'item' : 'items'}: ${lista.length - geotag} for duplicate photo and ${geotag} for photo taken far from the store`)
  return (
    <Cartao rotulo={tr('Suspeitas de duplicidade', 'Suspected duplicates')} className="ring-1 ring-critico-bg">
      <CabecalhoCartao titulo={titulo} dica={explicar(controle ? 'Cartão de suspeitas (controle)' : 'Cartão de suspeitas', 'claims-evidencia')}
        sub={controle ? tr(`Mesma assinatura de imagem em outra ação, ou geotag a mais de ${RAIO_GEOTAG_KM} km da loja. O valor da ação fica retido até a decisão do Controller.`,
          `Same image found in another action, or geotag more than ${RAIO_GEOTAG_KM} km from the store. The action amount stays on hold until the Controller decides.`)
          : tr('Suspeitas de duplicidade: mesma assinatura de imagem. O valor da ação fica retido até a decisão do Controller.',
            'Suspected duplicates: same image found in another action. The action amount stays on hold until the Controller decides.')} />
      <ul className="flex flex-col gap-4">
        {lista.map(({ suspeita: s, gemea: g }) => (
          <li key={s.id} className="grid gap-4 rounded-md bg-superficie-2 p-4 md:grid-cols-[1fr_1fr_auto] md:items-center">
            {[s, g].map((e, i) => e ? (
              <div key={e.id} className="flex items-center gap-3">
                <div className="w-28 flex-none"><FotoEvidencia id={e.id} item={e.item} enviadoPor={e.enviado_por} caminho={null} hash={e.hash_imagem} rotulo={tr(`Foto da ${e.acao_codigo}`, `Photo for ${e.acao_codigo}`)} semLegenda /></div>
                <div className="min-w-0 text-[14px]">
                  <b className="block">{e.cliente}</b>
                  <span className="num block text-[13px] text-tinta-2">{e.acao_codigo} · {tr('loja em', 'store in')} {e.cidade_loja}{controle && e.cidade_foto ? tr(` · foto em ${e.cidade_foto}`, ` · photo in ${e.cidade_foto}`) : ''}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge tom={STATUS_EV[e.status]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[e.status]?.rotulo ?? e.status}</StatusBadge>
                    <Dica texto={explicar('Nota', 'claims-evidencia-gemea')}><span className="num text-[13px] text-tinta-2">{tr('nota', 'score')} {e.nota_conformidade ?? tr('n/d', 'n/a')}/100</span></Dica>
                  </span>
                </div>
              </div>
            ) : suspeitaSoGeotag(s)
              ? <p key={`geo-${i}`} className="text-[13px]"><b><Termo contexto="claims-evidencia">{tr('Foto longe da loja', 'Photo taken far from the store')}</Termo>:</b> {EN
                ? <>taken in {s.cidade_foto ?? 'n/a'}, {km(s.distancia_km)} from the store in {s.cidade_loja}.</>
                : <>tirada em {s.cidade_foto ?? 'n/d'}, a {km(s.distancia_km)} da loja em {s.cidade_loja}.</>}</p>
              : <p key={`sem-${i}`} className="text-[13px] text-tinta-2">{tr('A outra ação está fora da sua carteira.', 'The other action is outside your portfolio.')}</p>)}
            <div className="flex flex-col items-start gap-1 md:items-end">
              <Dica texto={explicar('Valor retido', 'claims-evidencia')}><span className="num text-[13px] font-semibold text-critico">{tr(`${brl(s.valor_retido)} retidos`, `${brl(s.valor_retido)} on hold`)}</span></Dica>
              <LinkAcento para={`/evidencias/${s.id}`}>{tr('Analisar', 'Review')}</LinkAcento>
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
    { id: 'item', header: tr('Item', 'Item'), accessorKey: 'item', exportar: (e) => e.item, cell: ({ row: { original: e } }) => (
      <span className="block"><b className="block">{e.item}</b><span className="text-[12px] text-tinta-3">{QUEM_ENVIA[e.enviado_por]} · {e.tipo_nome}</span></span>) },
    { id: 'cliente', header: tr('Cliente e ação', 'Customer and action'), accessorFn: (e) => `${e.cliente} ${e.acao_codigo}`, exportar: (e) => `${e.cliente} · ${e.acao_codigo}`,
      cell: ({ row: { original: e } }) => <span className="block">{e.cliente}<span className="num block text-[12px] text-tinta-3">{e.acao_codigo}</span></span> },
    { id: 'nota', header: tr('Nota', 'Score'), accessorFn: (e) => e.nota_conformidade ?? -1, alinhar: 'direita', exportar: (e) => e.nota_conformidade ?? '', cell: ({ row: { original: e } }) => {
      const r = faixaRisco(e.nota_conformidade)
      return r ? <span className="inline-flex flex-col items-end gap-1"><span className="num">{e.nota_conformidade}</span><StatusBadge tom={RISCO[r].tom} contexto="claims-evidencia-risco">{RISCO[r].rotulo}</StatusBadge></span> : <span className="text-tinta-3">{tr('n/d', 'n/a')}</span>
    } },
    { id: 'valor', header: tr('Valor', 'Amount'), accessorFn: (e) => Number(e.valor), alinhar: 'direita', exportar: (e) => e.valor, cell: ({ getValue }) => brl(getValue() as number) },
    { id: 'situacao', header: tr('Situação', 'Status'), accessorFn: (e) => statusVisivel(e, controle), cell: ({ row: { original: e } }) => {
      const st = statusVisivel(e, controle)
      return <StatusBadge tom={STATUS_EV[st]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[st]?.rotulo ?? st}</StatusBadge>
    } },
    { id: 'prazo', header: tr('Prazo', 'Due date'), accessorFn: (e) => e.prazo_analise ?? e.prazo_parceiro ?? e.decidida_em ?? '', exportar: (e) => e.prazo_analise ?? e.prazo_parceiro ?? '', cell: ({ row: { original: e } }) =>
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
      <Migalhas itens={[{ rotulo: tr('Evidências', 'Evidence') }]} />
      <CabecalhoPagina titulo={<Termo contexto="claims-evidencia">{tr('Central de Evidências', 'Evidence Center')}</Termo>}
        pergunta={tr('Que evidência analiso primeiro e onde há risco?', 'Which proof of execution do I review first, and where is the risk?')} />
      {!r ? <Carregando /> : (
        <GradeKpis>
          <KpiCard rotulo={tr('Em análise', 'Under review')} contexto="claims-evidencia" valor={inteiroBR(r.em_analise)} para="/evidencias"
            comparacao={tr(`${inteiroBR(r.em_ajuste)} aguardando o parceiro refazer`, `${inteiroBR(r.em_ajuste)} waiting on the partner to resubmit`)} />
          <KpiCard rotulo={tr('Fora do prazo de análise', 'Overdue for review')} contexto="claims-evidencia" valor={inteiroBR(r.fora_prazo)}
            comparacao={tr('prazo: 5 dias úteis; suspeita, 10', 'due within 5 business days (10 if suspected)')} rodapeTom={r.fora_prazo > 0 ? 'critico' : undefined} />
          <KpiCard rotulo={controle ? tr('Suspeitas', 'Suspected') : tr('Suspeitas de duplicidade', 'Suspected duplicates')} contexto="claims-evidencia" valor={inteiroBR(nSuspeitas)} para="/evidencias?status=suspeita"
            comparacao={nSuspeitas > 0
              ? tr(`${controle && soGeotag.length > 0 ? `${soGeotag.length} por geotag; ` : ''}quem decide: ${NOME_PAPEL.controller}`,
                `${controle && soGeotag.length > 0 ? `${soGeotag.length} by geotag; ` : ''}decided by: ${NOME_PAPEL.controller}`)
              : tr('nenhuma agora', 'none right now')} rodapeTom={nSuspeitas > 0 ? 'critico' : undefined} />
          <KpiCard rotulo={tr('Valor retido', 'Amount on hold')} contexto="claims-evidencia" valor={brl(retido)} destaque
            comparacao={tr('100% do valor das ações com suspeita', '100% of the amount of suspected actions')} />
        </GradeKpis>
      )}

      {r && (
        <Cartao rotulo={tr('Aceite no primeiro envio', 'First-submission acceptance')}>
          <CabecalhoCartao dica={explicar('Aceite no 1º envio', 'claims-evidencia-aceite')} titulo={tr(`${pct(aceite)} das evidências são aceitas no 1º envio, ${aceite >= META_ACEITE_1O_ENVIO ? 'acima' : 'abaixo'} da meta de ${pct(META_ACEITE_1O_ENVIO)}`,
            `${pct(aceite)} of proofs of execution are accepted on first submission, ${aceite >= META_ACEITE_1O_ENVIO ? 'above' : 'below'} the ${pct(META_ACEITE_1O_ENVIO)} target`)}
            sub={tr(`${inteiroBR(r.aceitas_1o_envio)} de ${inteiroBR(r.decididas_ano)} itens enviados por clientes e vendedores e decididos em 2026; ${inteiroBR(r.recusadas_ano)} recusados no ano`,
              `${inteiroBR(r.aceitas_1o_envio)} of ${inteiroBR(r.decididas_ano)} items submitted by customers and sales reps and decided in 2026; ${inteiroBR(r.recusadas_ano)} rejected this year`)} />
          <VerComoTabela tabela={<TabelaSimples contexto="claims-evidencia-aceite" cabecalho={[tr('Indicador', 'Metric'), tr('Valor', 'Value')]} linhas={[
            [tr('Aceitas no 1º envio', 'Accepted on first submission'), inteiroBR(r.aceitas_1o_envio)], [tr('Decididas no ano', 'Decided this year'), inteiroBR(r.decididas_ano)],
            [tr('Aceite no 1º envio', 'First-submission acceptance'), pct(aceite, 1)], [tr('Meta', 'Target'), pct(META_ACEITE_1O_ENVIO)]]} />}>
            <Dica texto={explicar('Aceite no 1º envio', 'claims-evidencia-aceite')}><div className="pt-4"><BarraComMarcos valor={aceite} maximo={1} rotulo={tr(`Aceite no 1º envio: ${pct(aceite, 1)}; meta ${pct(META_ACEITE_1O_ENVIO)}`, `First-submission acceptance: ${pct(aceite, 1)}; target ${pct(META_ACEITE_1O_ENVIO)}`)}
              marcos={[{ valor: META_ACEITE_1O_ENVIO, rotulo: tr(`meta ${pct(META_ACEITE_1O_ENVIO)}`, `target ${pct(META_ACEITE_1O_ENVIO)}`) }]} escala={['0%', '50%', '100%']} /></div></Dica>
          </VerComoTabela>
        </Cartao>
      )}

      <Suspeitas controle={controle} />

      <Cartao rotulo={tr('Fila de evidências', 'Evidence queue')}>
        <Abas rotulo={tr('Situação', 'Status')} itens={SITUACOES.map((s) => ({
          rotulo: s.rotulo, ativo: situacao === s.chave,
          contador: s.chave === 'analise' ? r?.em_analise : s.chave === 'ajuste' ? r?.em_ajuste : undefined,
          aoClicar: () => { const p = new URLSearchParams(); if (s.chave !== 'analise') p.set('situacao', s.chave); setParams(p, { replace: true }) },
        }))} />
        <div className="my-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">{tr('Tipo de verba', 'Allowance type')}</Termo>
              <select value={tipo ?? ''} onChange={(e) => mudar('tipo', e.target.value || null)}
                className="h-8 rounded-sm bg-superficie px-2 text-[13px] text-tinta shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
                <option value="">{tr('Todos', 'All')}</option>
                {tipos.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select>
            </label>
            {decido && <Chip ativo={minhas} aoClicar={() => mudar('minhas', '1')}><Termo dica={explicar('Só as que eu decido', 'claims-evidencia')}>{tr('Só as que eu decido', 'Only the ones I decide')} ({NOME_PAPEL[perfil.papel]})</Termo></Chip>}
            {situacao === 'analise' && <Chip ativo={status === 'suspeita'} aoClicar={() => mudar('status', 'suspeita')}><Termo contexto="claims-evidencia">{tr('Só suspeitas', 'Suspected only')}</Termo></Chip>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">{tr('Risco pela nota', 'Risk by score')}</Termo>:</span>
            <Chip ativo={risco === 'risco'} aoClicar={() => mudar('risco', 'risco')}><Termo dica={explicar('Risco', 'claims-evidencia-risco')}>{tr('abaixo de 50', 'below 50')}</Termo></Chip>
            <Chip ativo={risco === 'revisao'} aoClicar={() => mudar('risco', 'revisao')}><Termo dica={explicar('Revisar', 'claims-evidencia-risco')}>{tr('50 a 79', '50 to 79')}</Termo></Chip>
            <Chip ativo={risco === 'conforme'} aoClicar={() => mudar('risco', 'conforme')}><Termo dica={explicar('Conforme', 'claims-evidencia-risco')}>{tr('80 ou mais', '80 or more')}</Termo></Chip>
            <span className="ml-2 text-[13px] text-tinta-2"><Termo contexto="claims-evidencia">{tr('Quem envia', 'Submitted by')}</Termo>:</span>
            {(['C', 'V', 'S'] as const).map((c) => <Chip key={c} ativo={quem === c} aoClicar={() => mudar('quem', c)}><Termo contexto="claims-evidencia-quem">{QUEM_ENVIA[c]}</Termo></Chip>)}
          </div>
        </div>
        {fila.error ? <Erro mensagem={(fila.error as Error).message} /> : !fila.data ? <Carregando /> : (
          <TabelaDados dados={linhas} colunas={colunas} rotulo={tr('Evidências', 'Evidence')} contexto="claims-evidencia" arquivo={tr('evidencias', 'evidence')} placeholderBusca={tr('Buscar item, ação ou cliente', 'Search item, action or customer')}
            ordemInicial={situacao === 'analise' || situacao === 'ajuste' ? [{ id: 'prazo', desc: false }] : [{ id: 'prazo', desc: true }]}
            linhaDestacada={(e) => statusVisivel(e, controle) === 'suspeita'} aoClicarLinha={(e) => navegar(`/evidencias/${e.id}`)}
            vazio={<EstadoVazio titulo={tr('Nenhuma evidência esperando você', 'No evidence waiting on you')}
              texto={tr('Quando um cliente ou vendedor enviar uma evidência que você decide, ela aparece aqui.', 'When a customer or sales rep submits a proof of execution that you decide, it shows up here.')} />} />
        )}
        <div className="mt-4 flex flex-col gap-3">
          <ComoCalculamos titulo={tr('Como calculamos a nota de conformidade', 'How we calculate the compliance score')}>
            {EN ? <>
              <p>The score runs from 0 to 100 and adds up four parts:</p>
              <p>New image: up to {NOTA.pesos.imagem} points (zero if the same image was already used in another action).</p>
              <p>{controle ? 'Location matches the store' : 'Other checks'}: up to {NOTA.pesos.local} points{controle ? ' (photo taken at the store; only control profiles see this part)' : ''}.</p>
              <p>Date within the action period: up to {NOTA.pesos.data} points.</p>
              <p>Checklist items visible: up to {NOTA.pesos.checklist} points (product on display {NOTA.checklist.produto}, point-of-sale material {NOTA.checklist.material}, identifiable store {NOTA.checklist.loja}).</p>
              <p>Bands: {NOTA.conforme} or more, compliant; {NOTA.revisao} to {NOTA.conforme - 1}, review carefully; below {NOTA.revisao}, at risk.</p>
              <p>Review deadline: 5 business days from submission (suspected: 10), excluding weekends and national holidays.</p>
            </> : <>
              <p>A nota vai de 0 a 100 e soma quatro partes:</p>
              <p>Imagem inédita: até {NOTA.pesos.imagem} pontos (zero se a mesma imagem já foi usada em outra ação).</p>
              <p>{controle ? 'Local confere com a loja' : 'Outras conferências'}: até {NOTA.pesos.local} pontos{controle ? ' (foto tirada na loja; só os perfis de controle veem esta parte)' : ''}.</p>
              <p>Data dentro do período da ação: até {NOTA.pesos.data} pontos.</p>
              <p>Itens do checklist visíveis: até {NOTA.pesos.checklist} pontos (produto exposto {NOTA.checklist.produto}, material de ponto de venda {NOTA.checklist.material}, loja identificável {NOTA.checklist.loja}).</p>
              <p>Faixas: {NOTA.conforme} ou mais, conforme; {NOTA.revisao} a {NOTA.conforme - 1}, revisar com atenção; abaixo de {NOTA.revisao}, risco.</p>
              <p>Prazo de análise: 5 dias úteis do envio (suspeita: 10), sem fins de semana e feriados nacionais.</p>
            </>}
          </ComoCalculamos>
          <Nota>
            {papeisQueDecidem.includes(perfil.papel)
              ? tr(`Você decide as evidências dos tipos que aprova. Suspeitas são decididas por ${NOME_PAPEL.controller}.`,
                `You decide proofs of execution for the types you approve. Suspected cases are decided by ${NOME_PAPEL.controller}.`)
              : perfil.papel === 'vendedor'
                ? tr('Você acompanha as evidências dos seus clientes e cobra quem precisa refazer.', 'You track proofs of execution from your customers and follow up with anyone who needs to resubmit.')
                : tr(`Você acompanha a fila. Quem decide: ${decisoresComuns}; nas suspeitas de duplicidade, ${NOME_PAPEL.controller}.`,
                  `You track the queue. Decided by: ${decisoresComuns}; for suspected duplicates, ${NOME_PAPEL.controller}.`)}
          </Nota>
        </div>
      </Cartao>
    </>
  )
}
