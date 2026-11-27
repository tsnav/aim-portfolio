/** Início do Vendedor: "O que faço hoje para meus clientes ganharem mais?" (só os próprios clientes, via RLS). */
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  BadgePrazo, BarraComMarcos, BotaoLink, CabecalhoCartao, Cartao, Carregando, ComoCalculamos, EstadoVazio, Erro,
  GradeKpis, KpiCard, LinkAcento, SeloSegmento, nomeSegmento,
  TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import {
  useAcoesAbertas, useCampanhasResumo, useCarteiraResumo, useClientes, useConsulta, type AcaoLinha,
} from '@/dados/consulta'
import { useAlertas } from '@/dados/alertas'
import { calcularSubida, volumesDeClientes } from '@/dados/segmento'
import { CAMPANHA_ATIVA, prazoSla, somarDias } from '@/lib/datas'
import { brl, inteiroBR, litros, pct } from '@/lib/formato'
import { NOME_PAPEL } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { EN, tr } from '@/lib/idioma'
import { CartaoAlertas, Saudacao } from './blocos'

const PISOS: Record<string, number> = { PLATINUM: 30000, GOLD: 10000, SILVER: 4000, BRONZE: 1000 }

function oQueFalta(a: AcaoLinha): { texto: string; prazo: string | null } {
  if (a.status === 'em_aprovacao') return { texto: tr(`Aprovação de ${NOME_PAPEL[a.etapa_papel ?? ''] ?? 'aprovador'}`, `${NOME_PAPEL[a.etapa_papel ?? ''] ?? 'Approver'} approval`), prazo: a.etapa_prazo }
  if (a.status === 'rascunho') return { texto: tr('Rascunho ou devolvida para ajuste', 'Draft or sent back for revision'), prazo: null }
  if (a.status === 'aguardando_evidencia') return { texto: tr('Evidência do cliente', 'Evidence from the customer'), prazo: somarDias(a.fim, 30) }
  if (a.status === 'aprovada') return { texto: tr('Execução e evidência', 'Execution and evidence'), prazo: somarDias(a.fim, 30) }
  return { texto: tr('Evidência em análise', 'Evidence under review'), prazo: null }
}

export default function InicioVendedor() {
  const perfil = usePerfil()
  const clientes = useClientes()
  const resumo = useCarteiraResumo()
  const acoes = useAcoesAbertas()
  const campanhas = useCampanhasResumo()
  const alertas = useAlertas()
  const perto = (clientes.data ?? []).filter((c) => c.perto_de_subir)
  const subidas = useConsulta(['subidas', perto.map((c) => c.id).join(',')], async () => {
    const vols = await volumesDeClientes(perto.map((c) => c.id))
    return perto.map((c) => ({ c, s: calcularSubida(vols.get(c.id)!, PISOS[c.proximo_segmento ?? ''] ?? 0), v: vols.get(c.id)! }))
  }, perto.length > 0)

  const erro = clientes.error ?? resumo.error ?? acoes.error ?? campanhas.error
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (!clientes.data || !resumo.data || !acoes.data) return <Carregando />

  const meus = clientes.data
  const disp = resumo.data.reduce((s, r) => s + Number(r.disponivel), 0)
  const comSaldo = meus.filter((c) => Number(c.verba_disponivel) > 0).length
  const aguardEvid = acoes.data.filter((a) => a.status === 'aguardando_evidencia')
  const camp = campanhas.data?.find((c) => c.campanha_codigo === CAMPANHA_ATIVA)
  const fila = acoes.data.filter((a) => ['em_aprovacao', 'rascunho', 'aguardando_evidencia', 'aprovada'].includes(a.status)).slice(0, 5)

  return (
    <>
      <Saudacao subtitulo={tr(`Seus ${meus.length} clientes · 4º tri de 2026, em andamento`, `Your ${meus.length} customers · Q4 2026, in progress`)}
        pergunta={tr('O que faço hoje para meus clientes ganharem mais?', 'What can I do today to help my customers earn more?')}
        acao={<BotaoLink para="/verbas/acoes/nova" variante="primario" grande icone={<Plus aria-hidden className="h-4 w-4" />}>{tr('Criar ação', 'Create action')}</BotaoLink>} />

      {/* versão de portfólio: sem os cartões que dariam zero nesta carteira (verba vencendo e clientes em risco) */}
      <GradeKpis colunas={4}>
        <KpiCard rotulo={tr('Verba disponível nos meus clientes', 'Allowance available across my customers')} dica={explicar('Verba disponível nos meus clientes')} valor={brl(disp)} para="/verbas/carteira"
          comparacao={comSaldo ? tr(`em ${comSaldo} clientes`, `across ${comSaldo} ${comSaldo === 1 ? 'customer' : 'customers'}`) : tr('nenhum cliente com saldo livre', 'no customer with available balance')} />
        <KpiCard rotulo={tr('Ações aguardando evidência', 'Actions awaiting evidence')} dica={explicar('Ações aguardando evidência')} valor={inteiroBR(aguardEvid.length)} para="/verbas/acoes?status=aguardando_evidencia" comparacao={tr('cobre o cliente', 'follow up with the customer')} />
        <KpiCard rotulo={tr('Clientes a menos de 15% de subir de segmento', 'Customers within 15% of moving up a tier')} dica={explicar('Clientes a menos de 15% de subir de segmento')} valor={inteiroBR(perto.length)} para="/clientes?status=perto"
          comparacao={perto.length === 1 ? perto[0].nome_fantasia : tr('veja quem são', 'see who they are')} />
        <KpiCard rotulo={tr('Atingimento da campanha ativa', 'Active campaign attainment')} dica={explicar('Atingimento da campanha ativa')} valor={camp ? tr(`${camp.na_meta} de ${camp.clientes}`, `${camp.na_meta} of ${camp.clientes}`) : tr('n/d', 'n/a')} para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}
          comparacao={camp ? <>{tr('na meta · projeção', 'on target · projected')} <span className="num">{camp.projetam_bater}</span></> : undefined} />
      </GradeKpis>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Cartao rotulo={tr('Aguardando você', 'Waiting on you')}>
          <CabecalhoCartao titulo={tr('Aguardando você', 'Waiting on you')} contexto="vendedor" dica={explicar('Aguardando você', 'vendedor')} sub={tr('Suas ações que dependem de alguém', 'Your actions waiting on someone')}
            acao={<LinkAcento para="/pendencias">{tr('Ver em Pendências', 'View full Inbox')}</LinkAcento>} />
          {fila.length === 0 ? <EstadoVazio titulo={tr('Nada parado nas suas ações.', 'None of your actions are stuck.')} /> : (
            <table className="w-full text-[14px]">
              <thead><tr className="text-left text-[13px] text-tinta-3">
                <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="vendedor" dica={explicar('Item', 'vendedor')}>{tr('Item', 'Item')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="vendedor" dica={explicar('Cliente', 'vendedor')}>{tr('Cliente', 'Customer')}</Termo></th>
                <th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="vendedor" dica={explicar('O que falta', 'vendedor')}>{tr('O que falta', "What's missing")}</Termo></th><th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="vendedor" dica={explicar('Prazo', 'vendedor')}>{tr('Prazo', 'Due date')}</Termo></th>
              </tr></thead>
              <tbody>
                {fila.map((a) => {
                  const f = oQueFalta(a)
                  return (
                    <tr key={a.codigo} className="hover:bg-[#FCFBF9]">
                      <td className="border-b border-linha py-3"><Link to={`/verbas/acoes/${a.codigo}`} className="font-semibold hover:underline"><span className="num">{a.codigo}</span> {a.tipo_nome}</Link></td>
                      <td className="border-b border-linha px-3 py-3">{a.cliente}</td>
                      <td className="border-b border-linha px-3 py-3 text-tinta-2">{f.texto}</td>
                      <td className="border-b border-linha py-3">{f.prazo ? <BadgePrazo {...prazoSla(f.prazo)} /> : <span className="text-tinta-3">{tr('n/d', 'n/a')}</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Cartao>
        <CartaoAlertas alertas={alertas.data} carregando={alertas.isLoading} erro={alertas.error as Error | null} />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <Cartao rotulo={tr('Clientes perto de subir', 'Customers close to moving up')}>
          <CabecalhoCartao titulo={tr('Clientes perto de subir', 'Customers close to moving up')} dica={explicar('Clientes perto de subir')}
            sub={tr('Média de 3 meses (MM3) a menos de 15% do piso do próximo segmento', '3-month average within 15% of the next tier floor')}
            acao={<LinkAcento para="/clientes?status=perto">{tr('Ver em Cliente 360', 'View in Customer 360')}</LinkAcento>} />
          {perto.length === 0 ? <EstadoVazio titulo={tr('Nenhum cliente a menos de 15% de subir.', 'No customer within 15% of moving up.')} /> : !subidas.data ? <Carregando /> : (
            <ul className="flex flex-col gap-5">
              {subidas.data.map(({ c, s, v }) => (
                <li key={c.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/clientes/${c.codigo}`} className="text-[16px] font-semibold hover:underline">{c.nome_fantasia}</Link>
                    <Termo dica={explicar('Segmento', 'vendedor')} className="inline-flex"><SeloSegmento codigo={c.segmento} /></Termo><span aria-hidden className="text-tinta-3">→</span><Termo dica={explicar('Segmento', 'vendedor')} className="inline-flex"><SeloSegmento codigo={c.proximo_segmento} /></Termo>
                    <Dica texto={explicar('MM3')}><span className="num ml-auto text-[13px] text-tinta-3">{tr('MM3', '3-month average')} {litros(c.mm3)}</span></Dica>
                  </div>
                  <p className="mt-1 text-[14px]">{EN
                    ? <>Needs to buy <b className="num">{litros(s.necessarioNov)}</b> or more in November to reach {nomeSegmento(c.proximo_segmento)} (<span className="num">+{litros(s.acimaDeOutubro)}</span> over October). Already bought <span className="num">{litros(v.novParcial)}</span>; at the current pace the month closes at <span className="num">{litros(s.ritmoNov)}</span>{s.faltamNoRitmo > 0 ? <>, so it needs <b className="num">{litros(s.faltamNoRitmo)}</b> above the current pace</> : ', which is enough'}.</>
                    : <>Precisa comprar <b className="num">{litros(s.necessarioNov)}</b> ou mais em novembro para virar {nomeSegmento(c.proximo_segmento)} (<span className="num">+{litros(s.acimaDeOutubro)}</span> sobre outubro). Já comprou <span className="num">{litros(v.novParcial)}</span>; no ritmo atual fecha em <span className="num">{litros(s.ritmoNov)}</span>{s.faltamNoRitmo > 0 ? <>, faltam <b className="num">{litros(s.faltamNoRitmo)}</b> acima do ritmo</> : ', o suficiente'}.</>}</p>
                  <VerComoTabela tabela={<TabelaSimples contexto="vendedor" cabecalho={[tr('Novembro', 'November'), tr('Litros', 'Liters')]} linhas={[
                    [tr('Comprado até hoje', 'Bought to date'), litros(v.novParcial)], [tr('Fechamento no ritmo atual', 'Close at current pace'), litros(s.ritmoNov)], [tr('Necessário para subir', 'Needed to move up'), litros(s.necessarioNov)],
                  ]} />}>
                    <BarraComMarcos valor={v.novParcial} projecao={s.ritmoNov} maximo={s.necessarioNov * 1.1} rotulo={tr(`${litros(v.novParcial)} comprados de ${litros(s.necessarioNov)} necessários`, `${litros(v.novParcial)} bought of ${litros(s.necessarioNov)} needed`)}
                      marcos={[{ valor: s.necessarioNov, rotulo: tr(`meta ${inteiroBR(s.necessarioNov)}`, `target ${inteiroBR(s.necessarioNov)}`) }]} />
                  </VerComoTabela>
                </li>
              ))}
            </ul>
          )}
          {subidas.data?.[0] && (
            <div className="mt-4">
              <ComoCalculamos>
                <p>{tr('MM3 de novembro', 'November 3-month average')} = ({tr('ago', 'Aug')} {inteiroBR(subidas.data[0].v.ago)} + {tr('set', 'Sep')} {inteiroBR(subidas.data[0].v.set)} + {tr('out', 'Oct')} {inteiroBR(subidas.data[0].v.out)}) ÷ 3 = {litros(subidas.data[0].s.mm3)}</p>
                <p>{tr('Para subir no fechamento de novembro: set + out + nov', 'To move up at the November close: Sep + Oct + Nov')} &gt; 3 × {inteiroBR(PISOS[subidas.data[0].c.proximo_segmento ?? ''])} → {inteiroBR(subidas.data[0].v.set)} + {inteiroBR(subidas.data[0].v.out)} + X &gt; {inteiroBR(3 * PISOS[subidas.data[0].c.proximo_segmento ?? ''])} → X ≥ {litros(subidas.data[0].s.necessarioNov)}</p>
                <p>{tr('Ritmo', 'Pace')}: {inteiroBR(subidas.data[0].v.novParcial)} {tr('L até o dia 8', 'L through the 8th')} → {inteiroBR(subidas.data[0].v.novParcial)} ÷ 8 × 30 = {litros(subidas.data[0].s.ritmoNov)}</p>
              </ComoCalculamos>
            </div>
          )}
        </Cartao>

        <Cartao rotulo={tr('Campanhas ativas', 'Active campaigns')}>
          <CabecalhoCartao titulo={tr('Campanha Q4 Volume Premium', 'Q4 Volume Premium campaign')} contexto="vendedor" dica={explicar('Campanha Q4 Volume Premium', 'vendedor')}
            sub={tr(`Seus ${camp?.clientes ?? meus.length} clientes · até 31/12`, `Your ${camp?.clientes ?? meus.length} customers · through Dec 31`)}
            acao={<LinkAcento para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}>{tr('Ver clientes e quanto falta', 'View customers and what is left')}</LinkAcento>} />
          {!camp ? <Carregando /> : (
            <>
              <p className="text-[15px]"><Dica texto={explicar('Na meta hoje', 'vendedor')}><b className="num text-[28px]">{camp.na_meta}</b></Dica> <span className="text-tinta-2">{EN
                ? <>of {camp.clientes} on target · projected <Dica texto={explicar('Projeção no ritmo atual')}><b className="num text-tinta">{camp.projetam_bater}</b></Dica> at the current pace</>
                : <>de {camp.clientes} na meta · projeção de <Dica texto={explicar('Projeção no ritmo atual')}><b className="num text-tinta">{camp.projetam_bater}</b></Dica> no ritmo atual</>}</span></p>
              <VerComoTabela tabela={<TabelaSimples contexto="vendedor" cabecalho={[tr('Situação', 'Status'), tr('Clientes', 'Customers'), tr('% dos seus', '% of yours')]} linhas={[
                [tr('Na meta hoje', 'On target today'), camp.na_meta, pct(camp.na_meta / camp.clientes)],
                [tr('Projeção no ritmo atual', 'Projected at current pace'), camp.projetam_bater, pct(camp.projetam_bater / camp.clientes)],
                [tr('Total na campanha', 'Total in campaign'), camp.clientes, pct(1)],
              ]} />}>
                <BarraComMarcos valor={camp.na_meta} projecao={camp.projetam_bater} maximo={camp.clientes} escala={['0', String(Math.round(camp.clientes / 2)), tr(`${camp.clientes} clientes`, `${camp.clientes} customers`)]}
                  rotulo={tr(`${camp.na_meta} clientes na meta, projeção ${camp.projetam_bater} de ${camp.clientes}`, `${camp.na_meta} customers on target, projected ${camp.projetam_bater} of ${camp.clientes}`)} />
              </VerComoTabela>
              <Dica texto={explicar('Atingimento', 'vendedor')}><p className="mt-3 text-[13px] text-tinta-2">{tr('Atingimento', 'Attainment')}: <span className="num">{pct(camp.na_meta / camp.clientes)}</span> {tr('dos seus clientes hoje; vale o segmento congelado em 01/10/2026.', 'of your customers today; based on the tier frozen on Oct 1, 2026.')}</p></Dica>
            </>
          )}
        </Cartao>
      </section>
      <p className="text-[12px] text-tinta-3">{tr(`Você vê só os clientes da sua carteira (${perfil.nome}).`, `You only see customers in your portfolio (${perfil.nome}).`)}</p>
    </>
  )
}
