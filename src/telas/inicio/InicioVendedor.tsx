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
import { CartaoAlertas, Saudacao } from './blocos'

const PISOS: Record<string, number> = { PLATINUM: 30000, GOLD: 10000, SILVER: 4000, BRONZE: 1000 }

function oQueFalta(a: AcaoLinha): { texto: string; prazo: string | null } {
  if (a.status === 'em_aprovacao') return { texto: `Aprovação de ${NOME_PAPEL[a.etapa_papel ?? ''] ?? 'aprovador'}`, prazo: a.etapa_prazo }
  if (a.status === 'rascunho') return { texto: 'Rascunho ou devolvida para ajuste', prazo: null }
  if (a.status === 'aguardando_evidencia') return { texto: 'Evidência do cliente', prazo: somarDias(a.fim, 30) }
  if (a.status === 'aprovada') return { texto: 'Execução e evidência', prazo: somarDias(a.fim, 30) }
  return { texto: 'Evidência em análise', prazo: null }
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
      <Saudacao subtitulo={`Seus ${meus.length} clientes · 4º tri de 2026, em andamento`} pergunta="O que faço hoje para meus clientes ganharem mais?"
        acao={<BotaoLink para="/verbas/acoes/nova" variante="primario" grande icone={<Plus aria-hidden className="h-4 w-4" />}>Criar ação</BotaoLink>} />

      {/* versão de portfólio: sem os cartões que dariam zero nesta carteira (verba vencendo e clientes em risco) */}
      <GradeKpis colunas={4}>
        <KpiCard rotulo="Verba disponível nos meus clientes" valor={brl(disp)} para="/verbas/carteira" comparacao={comSaldo ? `em ${comSaldo} clientes` : 'nenhum cliente com saldo livre'} />
        <KpiCard rotulo="Ações aguardando evidência" valor={inteiroBR(aguardEvid.length)} para="/verbas/acoes?status=aguardando_evidencia" comparacao="cobre o cliente" />
        <KpiCard rotulo="Clientes a menos de 15% de subir de segmento" valor={inteiroBR(perto.length)} para="/clientes?status=perto" comparacao={perto.length === 1 ? perto[0].nome_fantasia : 'veja quem são'} />
        <KpiCard rotulo="Atingimento da campanha ativa" valor={camp ? `${camp.na_meta} de ${camp.clientes}` : 'n/d'} para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}
          comparacao={camp ? <>na meta · projeção <span className="num">{camp.projetam_bater}</span></> : undefined} />
      </GradeKpis>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Cartao rotulo="Aguardando você">
          <CabecalhoCartao titulo="Aguardando você" contexto="vendedor" sub="Suas ações que dependem de alguém" acao={<LinkAcento para="/pendencias">Ver em Pendências</LinkAcento>} />
          {fila.length === 0 ? <EstadoVazio titulo="Nada parado nas suas ações." /> : (
            <table className="w-full text-[14px]">
              <thead><tr className="text-left text-[13px] text-tinta-3">
                <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="vendedor">Item</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="vendedor">Cliente</Termo></th>
                <th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="vendedor">O que falta</Termo></th><th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="vendedor">Prazo</Termo></th>
              </tr></thead>
              <tbody>
                {fila.map((a) => {
                  const f = oQueFalta(a)
                  return (
                    <tr key={a.codigo} className="hover:bg-[#FCFBF9]">
                      <td className="border-b border-linha py-3"><Link to={`/verbas/acoes/${a.codigo}`} className="font-semibold hover:underline"><span className="num">{a.codigo}</span> {a.tipo_nome}</Link></td>
                      <td className="border-b border-linha px-3 py-3">{a.cliente}</td>
                      <td className="border-b border-linha px-3 py-3 text-tinta-2">{f.texto}</td>
                      <td className="border-b border-linha py-3">{f.prazo ? <BadgePrazo {...prazoSla(f.prazo)} /> : <span className="text-tinta-3">n/d</span>}</td>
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
        <Cartao rotulo="Clientes perto de subir">
          <CabecalhoCartao titulo="Clientes perto de subir" sub="Média de 3 meses (MM3) a menos de 15% do piso do próximo segmento" acao={<LinkAcento para="/clientes?status=perto">Ver em Cliente 360</LinkAcento>} />
          {perto.length === 0 ? <EstadoVazio titulo="Nenhum cliente a menos de 15% de subir." /> : !subidas.data ? <Carregando /> : (
            <ul className="flex flex-col gap-5">
              {subidas.data.map(({ c, s, v }) => (
                <li key={c.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/clientes/${c.codigo}`} className="text-[16px] font-semibold hover:underline">{c.nome_fantasia}</Link>
                    <Termo dica={explicar('Segmento', 'vendedor')} className="inline-flex"><SeloSegmento codigo={c.segmento} /></Termo><span aria-hidden className="text-tinta-3">→</span><Termo dica={explicar('Segmento', 'vendedor')} className="inline-flex"><SeloSegmento codigo={c.proximo_segmento} /></Termo>
                    <Dica texto={explicar('MM3')}><span className="num ml-auto text-[13px] text-tinta-3">MM3 {litros(c.mm3)}</span></Dica>
                  </div>
                  <p className="mt-1 text-[14px]">Precisa comprar <b className="num">{litros(s.necessarioNov)}</b> ou mais em novembro para virar {nomeSegmento(c.proximo_segmento)} (<span className="num">+{litros(s.acimaDeOutubro)}</span> sobre outubro). Já comprou <span className="num">{litros(v.novParcial)}</span>; no ritmo atual fecha em <span className="num">{litros(s.ritmoNov)}</span>{s.faltamNoRitmo > 0 ? <>, faltam <b className="num">{litros(s.faltamNoRitmo)}</b> acima do ritmo</> : ', o suficiente'}.</p>
                  <VerComoTabela tabela={<TabelaSimples contexto="vendedor" cabecalho={['Novembro', 'Litros']} linhas={[
                    ['Comprado até hoje', litros(v.novParcial)], ['Fechamento no ritmo atual', litros(s.ritmoNov)], ['Necessário para subir', litros(s.necessarioNov)],
                  ]} />}>
                    <BarraComMarcos valor={v.novParcial} projecao={s.ritmoNov} maximo={s.necessarioNov * 1.1} rotulo={`${litros(v.novParcial)} comprados de ${litros(s.necessarioNov)} necessários`}
                      marcos={[{ valor: s.necessarioNov, rotulo: `meta ${inteiroBR(s.necessarioNov)}` }]} />
                  </VerComoTabela>
                </li>
              ))}
            </ul>
          )}
          {subidas.data?.[0] && (
            <div className="mt-4">
              <ComoCalculamos>
                <p>MM3 de novembro = (ago {inteiroBR(subidas.data[0].v.ago)} + set {inteiroBR(subidas.data[0].v.set)} + out {inteiroBR(subidas.data[0].v.out)}) ÷ 3 = {litros(subidas.data[0].s.mm3)}</p>
                <p>Para subir no fechamento de novembro: set + out + nov &gt; 3 × {inteiroBR(PISOS[subidas.data[0].c.proximo_segmento ?? ''])} → {inteiroBR(subidas.data[0].v.set)} + {inteiroBR(subidas.data[0].v.out)} + X &gt; {inteiroBR(3 * PISOS[subidas.data[0].c.proximo_segmento ?? ''])} → X ≥ {litros(subidas.data[0].s.necessarioNov)}</p>
                <p>Ritmo: {inteiroBR(subidas.data[0].v.novParcial)} L até o dia 8 → {inteiroBR(subidas.data[0].v.novParcial)} ÷ 8 × 30 = {litros(subidas.data[0].s.ritmoNov)}</p>
              </ComoCalculamos>
            </div>
          )}
        </Cartao>

        <Cartao rotulo="Campanhas ativas">
          <CabecalhoCartao titulo="Campanha Q4 Volume Premium" contexto="vendedor" sub={`Seus ${camp?.clientes ?? meus.length} clientes · até 31/12`} acao={<LinkAcento para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}>Ver clientes e quanto falta</LinkAcento>} />
          {!camp ? <Carregando /> : (
            <>
              <p className="text-[15px]"><Dica texto={explicar('Na meta hoje', 'vendedor')}><b className="num text-[28px]">{camp.na_meta}</b></Dica> <span className="text-tinta-2">de {camp.clientes} na meta · projeção de <Dica texto={explicar('Projeção no ritmo atual')}><b className="num text-tinta">{camp.projetam_bater}</b></Dica> no ritmo atual</span></p>
              <VerComoTabela tabela={<TabelaSimples contexto="vendedor" cabecalho={['Situação', 'Clientes', '% dos seus']} linhas={[
                ['Na meta hoje', camp.na_meta, pct(camp.na_meta / camp.clientes)],
                ['Projeção no ritmo atual', camp.projetam_bater, pct(camp.projetam_bater / camp.clientes)],
                ['Total na campanha', camp.clientes, pct(1)],
              ]} />}>
                <BarraComMarcos valor={camp.na_meta} projecao={camp.projetam_bater} maximo={camp.clientes} escala={['0', String(Math.round(camp.clientes / 2)), `${camp.clientes} clientes`]}
                  rotulo={`${camp.na_meta} clientes na meta, projeção ${camp.projetam_bater} de ${camp.clientes}`} />
              </VerComoTabela>
              <Dica texto={explicar('Atingimento', 'vendedor')}><p className="mt-3 text-[13px] text-tinta-2">Atingimento: <span className="num">{pct(camp.na_meta / camp.clientes)}</span> dos seus clientes hoje; vale o segmento congelado em 01/10/2026.</p></Dica>
            </>
          )}
        </Cartao>
      </section>
      <p className="text-[12px] text-tinta-3">Você vê só os clientes da sua carteira ({perfil.nome}).</p>
    </>
  )
}
