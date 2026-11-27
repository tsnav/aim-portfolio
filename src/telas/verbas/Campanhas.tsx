/** Verbas · Campanhas ativas (6.8): "Quantos clientes vão bater a meta e quanto falta para cada um?". */
import { Link } from 'react-router-dom'
import { Clock, Plus } from 'lucide-react'
import { BarraComMarcos, BotaoLink, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Erro, LinkAcento, Nota, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { useCampanhasResumo, useConsulta } from '@/dados/consulta'
import { explicar } from '@/lib/glossario'
import { supabase, exigir } from '@/lib/supabase'
import { brl, data, numero, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { veTudo } from '@/lib/perfis'
import { EM_FLUXO, STATUS_CAMPANHA, useCampanhasP1, type CampanhaP1 } from './campanhaDados'
import { nomeTrimestre, useContratos } from './Contratos'
import { EN, tr } from '@/lib/idioma'

const CTX = 'campanhas'

/** Contrato anual de Co-Op e Display (caminho B): metas trimestrais e saldo de marketing e imagem. */
function CartaoContrato({ c }: { c: CampanhaP1 }) {
  const q = useContratos()
  const linhas = (q.data ?? []).filter((l) => l.campanha_codigo === c.codigo)
  const tris = [...new Set(linhas.map((l) => l.trimestre))].sort().reverse()
  const apurado = tris.find((t) => linhas.some((l) => l.trimestre === t && l.status !== 'em_apuracao'))
  const doTri = linhas.filter((l) => l.trimestre === apurado)
  const emApuracao = tris.find((t) => linhas.some((l) => l.trimestre === t && l.status === 'em_apuracao'))
  const disponivel = linhas.reduce((s, l) => s + Number(l.disponivel), 0)
  return (
    <Cartao rotulo={c.nome}>
      <CabecalhoCartao titulo={c.nome} dica={explicar('Contrato de Co-Op e Display', CTX)} sub={tr(`${data(c.inicio)} a ${data(c.fim)} · ${c.tipo_nome} · contrato anual com metas trimestrais · ${pct(c.taxa_base, 1)} do faturado ao bater a meta${c.id_operacoes ? ` · ID ${c.id_operacoes}` : ''}`,
          `${data(c.inicio)} to ${data(c.fim)} · ${c.tipo_nome} · annual contract with quarterly targets · ${pct(c.taxa_base, 1)} of invoiced sales when the target is hit${c.id_operacoes ? ` · ID ${c.id_operacoes}` : ''}`)}
        acao={<LinkAcento para="/verbas/carteira">{tr('Ver saldos na carteira', 'View balances in the wallet')}</LinkAcento>} />
      {!q.data ? <Carregando /> : (
        <Dica texto={explicar('Bateram a meta do trimestre', CTX)}><p className="text-[15px]">{apurado ? <><b className="num text-[28px]">{doTri.filter((l) => l.atingiu).length}</b> <span className="text-tinta-2">{EN ? <>of <span className="num">{doTri.length}</span> customers hit the {nomeTrimestre(apurado)} target</> : <>de <span className="num">{doTri.length}</span> clientes bateram a meta do {nomeTrimestre(apurado)}</>}</span></> : tr('Nenhum trimestre apurado ainda.', 'No quarter settled yet.')}
          {' '}<span className="text-tinta-2">· {tr('saldo disponível', 'available balance')} <b className="num text-tinta">{brl(disponivel)}</b>{emApuracao ? tr(` · ${nomeTrimestre(emApuracao)} em apuração`, ` · ${nomeTrimestre(emApuracao)} being settled`) : ''}</span></p></Dica>
      )}
      <div className="mt-3"><Nota>{tr('Ao bater a meta, o saldo vale 3 meses para o vendedor inserir a ação e o cliente comprovar; sem aprovação de pagamento.', 'Once the target is hit, the balance is valid for 3 months for the sales rep to enter the action and the customer to provide proof; no payment approval.')}</Nota></div>
    </Cartao>
  )
}

/** Campanhas que ainda não estão ativas: em aprovação, aguardando agreements, rascunhos e reprovadas recentes. */
function CampanhasEmFluxo({ itens }: { itens: CampanhaP1[] }) {
  if (itens.length === 0) return null
  return (
    <Cartao rotulo={tr('Campanhas em aprovação e aguardando agreements', 'Campaigns in approval and awaiting agreements')}>
      <CabecalhoCartao titulo={tr('Antes de ativar', 'Before activation')} dica={explicar('Antes de ativar', CTX)} contexto={CTX} sub={tr('Campanhas criadas por Trade Marketing ou RGM, em aprovação em paralelo ou aguardando o ID do agreement', 'Campaigns created by Trade Marketing or RGM, in parallel approval or awaiting the agreement ID')} />
      <ul className="flex flex-col gap-2">
        {itens.map((c) => {
          const st = STATUS_CAMPANHA[c.status] ?? { rotulo: c.status_rotulo, tom: 'neutro' as const }
          return (
            <li key={c.codigo} className="flex flex-wrap items-center gap-3 rounded-md bg-superficie-2 p-3 text-[14px]">
              <StatusBadge tom={st.tom} contexto={CTX}>{st.rotulo}</StatusBadge>
              <span className="min-w-0 flex-1"><b>{c.nome}</b><span className="block text-[12px] text-tinta-2">{c.tipo_nome} · {data(c.inicio)} {tr('a', 'to')} {data(c.fim)} · {tr('criada por', 'created by')} {c.criada_por ?? tr('n/d', 'n/a')}{c.status === 'em_aprovacao' ? tr(` · ${c.aprovadas} de ${c.etapas} aprovaram`, ` · ${c.aprovadas} of ${c.etapas} approved`) : ''}</span></span>
              {c.pode_decidir && <StatusBadge tom="acento" contexto={CTX} dica={explicar('Sua aprovação', CTX)}>{tr('Sua aprovação', 'Your approval')}</StatusBadge>}
              {c.pode_informar_id && <StatusBadge tom="acento" contexto={CTX} dica={explicar('Informar o ID', CTX)}>{tr('Informar o ID', 'Enter the ID')}</StatusBadge>}
              <LinkAcento para={`/verbas/campanhas/${c.codigo}`}>{tr('Abrir', 'Open')}</LinkAcento>
            </li>
          )
        })}
      </ul>
    </Cartao>
  )
}

const ORDEM = ['COPPER', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM']
const MULT: Record<string, number> = { COPPER: 0.6, BRONZE: 0.8, SILVER: 1, GOLD: 1.2, PLATINUM: 1.4 }

export default function Campanhas() {
  const perfil = usePerfil()
  const resumo = useCampanhasResumo()
  const p1 = useCampanhasP1()
  const contratos = (p1.data ?? []).filter((c) => c.status === 'ativa' && c.caminho === 'B')
  const ativas = (resumo.data ?? []).filter((c) => c.campanha_status === 'ativa' && !contratos.some((k) => k.codigo === c.campanha_codigo))
  const seg = useConsulta(['campanha-segmentos'], async () => {
    const linhas = exigir<{ campanha_id: number; segmento_congelado: string; taxa_efetiva: number }[]>(
      await supabase.from('v_f4_campanha_cliente').select('campanha_id, segmento_congelado, taxa_efetiva').eq('campanha_status', 'ativa'))
    return linhas
  })
  if (resumo.error) return <Erro mensagem={(resumo.error as Error).message} />
  if (!resumo.data || p1.isLoading) return <Carregando />
  const escopo = perfil.papel === 'vendedor' ? tr(' (seus clientes)', ' (your customers)') : perfil.papel === 'gerente' ? tr(` (região ${perfil.regiaoNome})`, ` (${perfil.regiaoNome} region)`) : ''

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Campanhas', 'Campaigns') }]} />
      <CabecalhoPagina titulo={tr('Campanhas ativas', 'Active campaigns')} pergunta={tr('Quantos clientes vão bater a meta e quanto falta para cada um?', 'How many customers will hit the target, and how far is each one?')}
        acoes={<>
          <BotaoLink para="/verbas/campanhas/historico">{tr('Histórico de campanhas', 'Campaign history')}</BotaoLink>
          <BotaoLink para="/verbas/campanhas/nova" variante="primario" icone={<Plus aria-hidden className="h-4 w-4" />}>{tr('Nova campanha', 'New campaign')}</BotaoLink>
        </>} />
      {veTudo(perfil.papel) && <CampanhasEmFluxo itens={(p1.data ?? []).filter((c) => EM_FLUXO.includes(c.status))} />}
      {ativas.map((c) => {
        const dias = Math.max(0, diasEntre(HOJE, c.fim))
        const linhas = (seg.data ?? []).filter((s) => s.campanha_id === c.campanha_id)
        return (
          <section key={c.campanha_codigo} className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
            <Cartao rotulo={c.campanha}>
              <CabecalhoCartao titulo={c.campanha} dica={explicar('Campanha ativa', CTX)} sub={tr(`${data(c.inicio)} a ${data(c.fim)} · Acordos Comerciais · meta em litros ${c.metrica === 'litros_premium' ? 'de linhas premium' : ''} · taxa base 3,0% × multiplicador do segmento${escopo}`,
                  `${data(c.inicio)} to ${data(c.fim)} · Commercial Agreements · target in liters${c.metrica === 'litros_premium' ? ' of premium lines' : ''} · base rate ${pct(0.03, 1)} × tier multiplier${escopo}`)}
                acao={<LinkAcento para={`/verbas/campanhas/${c.campanha_codigo}`}>{tr('Abrir detalhe', 'Open details')}</LinkAcento>} />
              <Dica texto={explicar('Clientes na meta', CTX)}><p><b className="num text-[36px]">{c.na_meta}</b> <span className="text-tinta-2">{EN ? <>of <span className="num">{c.clientes}</span> customers on target · projection <b className="num text-tinta">{c.projetam_bater}</b></> : <>de <span className="num">{c.clientes}</span> clientes na meta · projeção <b className="num text-tinta">{c.projetam_bater}</b></>}</span></p></Dica>
              <VerComoTabela tabela={<TabelaSimples contexto={CTX} cabecalho={[tr('Situação', 'Status'), tr('Clientes', 'Customers'), tr('% do total', '% of total')]} linhas={[
                [tr('Na meta hoje', 'On target today'), c.na_meta, pct(c.na_meta / c.clientes)],
                [tr('Projeção de fechamento', 'Closing projection'), c.projetam_bater, pct(c.projetam_bater / c.clientes)],
                [tr('Total na campanha', 'Total in campaign'), c.clientes, pct(1)],
              ]} />}>
                <BarraComMarcos valor={c.na_meta} projecao={c.projetam_bater} maximo={c.clientes} escala={['0', String(Math.round(c.clientes / 2)), tr(`${c.clientes} clientes`, `${c.clientes} customers`)]}
                  rotulo={tr(`${c.na_meta} clientes na meta, projeção ${c.projetam_bater} de ${c.clientes}`, `${c.na_meta} customers on target, projection ${c.projetam_bater} of ${c.clientes}`)} />
              </VerComoTabela>
              <div className="mt-4 flex flex-wrap gap-2">
                <StatusBadge tom="neutro" dica={explicar('Selo na meta', CTX)}>{tr('Na meta', 'On target')} {pct(c.na_meta / c.clientes)}</StatusBadge>
                <StatusBadge tom="acento" dica={explicar('Selo projeção', CTX)}>{tr('Projeção', 'Projection')} {pct(c.projetam_bater / c.clientes)}</StatusBadge>
                <StatusBadge tom="neutro" icone={Clock} dica={explicar('Selo faltam dias', CTX)}>{tr(`Faltam ${dias} dias`, `${dias} ${dias === 1 ? 'day' : 'days'} left`)}</StatusBadge>
              </div>
              <div className="mt-4"><Nota>{tr('Barra cheia = hoje; tracejado = projeção no ritmo atual (realizado ÷ dias decorridos × dias da campanha).', 'Solid bar = today; dashed = projection at the current pace (actual ÷ days elapsed × campaign days).')}</Nota></div>
            </Cartao>
            <Cartao rotulo={tr('Taxa por segmento', 'Rate by tier')}>
              <CabecalhoCartao titulo={tr('Taxa de recompensa por segmento', 'Reward rate by tier')} dica={explicar('Taxa de recompensa por segmento', CTX)} contexto={CTX} sub={tr('Vale o segmento vigente em 01/10/2026 (congelado durante a campanha)', `The tier in effect on ${data('2026-10-01')} applies (frozen for the campaign)`)} />
              <table className="w-full text-[14px]">
                <thead><tr className="text-left text-[13px] text-tinta-3"><th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX} dica={explicar('Segmento', CTX)}>{tr('Segmento', 'Tier')}</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Multiplicador', CTX)}>{tr('Multiplicador', 'Multiplier')}</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Taxa', CTX)}>{tr('Taxa', 'Rate')}</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX} dica={explicar('Clientes', CTX)}>{tr('Clientes', 'Customers')}</Termo></th></tr></thead>
                <tbody>{ORDEM.map((s) => (
                  <tr key={s}><td className="border-b border-linha py-2.5"><SeloSegmento codigo={s} /></td>
                    <td className="num border-b border-linha py-2.5 text-right">{numero(MULT[s], 1)}x</td>
                    <td className="num border-b border-linha py-2.5 text-right">{pct(0.03 * MULT[s], 1)}</td>
                    <td className="num border-b border-linha py-2.5 text-right"><Link className="hover:underline" to={`/verbas/campanhas/${c.campanha_codigo}?segmento=${s}`}>{linhas.filter((l) => l.segmento_congelado === s).length}</Link></td></tr>
                ))}</tbody>
              </table>
            </Cartao>
          </section>
        )
      })}
      {contratos.map((c) => <CartaoContrato key={c.codigo} c={c} />)}
      <Nota>{tr('Campanhas de Mix e de inauguração de lojas aparecem aqui quando cadastradas; no seed da demo a campanha ativa do 4º tri é a Q4 Volume Premium.', 'Mix and new-store campaigns appear here once registered; in this demo, the active Q4 campaign is Q4 Volume Premium.')}</Nota>
    </>
  )
}
