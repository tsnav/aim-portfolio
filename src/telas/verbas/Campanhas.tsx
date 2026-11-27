/** Verbas · Campanhas ativas (6.8): "Quantos clientes vão bater a meta e quanto falta para cada um?". */
import { Link } from 'react-router-dom'
import { Clock, Plus } from 'lucide-react'
import { BarraComMarcos, BotaoLink, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Erro, LinkAcento, Nota, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { useCampanhasResumo, useConsulta } from '@/dados/consulta'
import { explicar } from '@/lib/glossario'
import { supabase, exigir } from '@/lib/supabase'
import { brl, data, pct } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { veTudo } from '@/lib/perfis'
import { EM_FLUXO, STATUS_CAMPANHA, useCampanhasP1, type CampanhaP1 } from './campanhaDados'
import { nomeTrimestre, useContratos } from './Contratos'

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
      <CabecalhoCartao titulo={c.nome} dica={explicar('Contrato de Co-Op e Display', CTX)} sub={`${data(c.inicio)} a ${data(c.fim)} · ${c.tipo_nome} · contrato anual com metas trimestrais · ${pct(c.taxa_base, 1)} do faturado ao bater a meta${c.id_operacoes ? ` · ID ${c.id_operacoes}` : ''}`}
        acao={<LinkAcento para="/verbas/carteira">Ver saldos na carteira</LinkAcento>} />
      {!q.data ? <Carregando /> : (
        <Dica texto={explicar('Bateram a meta do trimestre', CTX)}><p className="text-[15px]">{apurado ? <><b className="num text-[28px]">{doTri.filter((l) => l.atingiu).length}</b> <span className="text-tinta-2">de <span className="num">{doTri.length}</span> clientes bateram a meta do {nomeTrimestre(apurado)}</span></> : 'Nenhum trimestre apurado ainda.'}
          {' '}<span className="text-tinta-2">· saldo disponível <b className="num text-tinta">{brl(disponivel)}</b>{emApuracao ? ` · ${nomeTrimestre(emApuracao)} em apuração` : ''}</span></p></Dica>
      )}
      <div className="mt-3"><Nota>Ao bater a meta, o saldo vale 3 meses para o vendedor inserir a ação e o cliente comprovar; sem aprovação de pagamento.</Nota></div>
    </Cartao>
  )
}

/** Campanhas que ainda não estão ativas: em aprovação, aguardando agreements, rascunhos e reprovadas recentes. */
function CampanhasEmFluxo({ itens }: { itens: CampanhaP1[] }) {
  if (itens.length === 0) return null
  return (
    <Cartao rotulo="Campanhas em aprovação e aguardando agreements">
      <CabecalhoCartao titulo="Antes de ativar" contexto={CTX} sub="Campanhas criadas por Trade Marketing ou RGM, em aprovação em paralelo ou aguardando o ID do agreement" />
      <ul className="flex flex-col gap-2">
        {itens.map((c) => {
          const st = STATUS_CAMPANHA[c.status] ?? { rotulo: c.status_rotulo, tom: 'neutro' as const }
          return (
            <li key={c.codigo} className="flex flex-wrap items-center gap-3 rounded-md bg-superficie-2 p-3 text-[14px]">
              <StatusBadge tom={st.tom} contexto={CTX}>{st.rotulo}</StatusBadge>
              <span className="min-w-0 flex-1"><b>{c.nome}</b><span className="block text-[12px] text-tinta-2">{c.tipo_nome} · {data(c.inicio)} a {data(c.fim)} · criada por {c.criada_por ?? 'n/d'}{c.status === 'em_aprovacao' ? ` · ${c.aprovadas} de ${c.etapas} aprovaram` : ''}</span></span>
              {c.pode_decidir && <StatusBadge tom="acento" contexto={CTX}>Sua aprovação</StatusBadge>}
              {c.pode_informar_id && <StatusBadge tom="acento" contexto={CTX}>Informar o ID</StatusBadge>}
              <LinkAcento para={`/verbas/campanhas/${c.codigo}`}>Abrir</LinkAcento>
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
  const escopo = perfil.papel === 'vendedor' ? ' (seus clientes)' : perfil.papel === 'gerente' ? ` (região ${perfil.regiaoNome})` : ''

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Campanhas' }]} />
      <CabecalhoPagina titulo="Campanhas ativas" pergunta="Quantos clientes vão bater a meta e quanto falta para cada um?"
        acoes={<>
          <BotaoLink para="/verbas/campanhas/historico">Histórico de campanhas</BotaoLink>
          <BotaoLink para="/verbas/campanhas/nova" variante="primario" icone={<Plus aria-hidden className="h-4 w-4" />}>Nova campanha</BotaoLink>
        </>} />
      {veTudo(perfil.papel) && <CampanhasEmFluxo itens={(p1.data ?? []).filter((c) => EM_FLUXO.includes(c.status))} />}
      {ativas.map((c) => {
        const dias = Math.max(0, diasEntre(HOJE, c.fim))
        const linhas = (seg.data ?? []).filter((s) => s.campanha_id === c.campanha_id)
        return (
          <section key={c.campanha_codigo} className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
            <Cartao rotulo={c.campanha}>
              <CabecalhoCartao titulo={c.campanha} dica={explicar('Campanha ativa', CTX)} sub={`${data(c.inicio)} a ${data(c.fim)} · Acordos Comerciais · meta em litros ${c.metrica === 'litros_premium' ? 'de linhas premium' : ''} · taxa base 3,0% × multiplicador do segmento${escopo}`}
                acao={<LinkAcento para={`/verbas/campanhas/${c.campanha_codigo}`}>Abrir detalhe</LinkAcento>} />
              <Dica texto={explicar('Clientes na meta', CTX)}><p><b className="num text-[36px]">{c.na_meta}</b> <span className="text-tinta-2">de <span className="num">{c.clientes}</span> clientes na meta · projeção <b className="num text-tinta">{c.projetam_bater}</b></span></p></Dica>
              <VerComoTabela tabela={<TabelaSimples contexto={CTX} cabecalho={['Situação', 'Clientes', '% do total']} linhas={[
                ['Na meta hoje', c.na_meta, pct(c.na_meta / c.clientes)],
                ['Projeção de fechamento', c.projetam_bater, pct(c.projetam_bater / c.clientes)],
                ['Total na campanha', c.clientes, pct(1)],
              ]} />}>
                <BarraComMarcos valor={c.na_meta} projecao={c.projetam_bater} maximo={c.clientes} escala={['0', String(Math.round(c.clientes / 2)), `${c.clientes} clientes`]}
                  rotulo={`${c.na_meta} clientes na meta, projeção ${c.projetam_bater} de ${c.clientes}`} />
              </VerComoTabela>
              <div className="mt-4 flex flex-wrap gap-2">
                <StatusBadge tom="neutro" dica={explicar('Selo na meta', CTX)}>Na meta {pct(c.na_meta / c.clientes)}</StatusBadge>
                <StatusBadge tom="acento" dica={explicar('Selo projeção', CTX)}>Projeção {pct(c.projetam_bater / c.clientes)}</StatusBadge>
                <StatusBadge tom="neutro" icone={Clock} dica={explicar('Selo faltam dias', CTX)}>Faltam {dias} dias</StatusBadge>
              </div>
              <div className="mt-4"><Nota>Barra cheia = hoje; tracejado = projeção no ritmo atual (realizado ÷ dias decorridos × dias da campanha).</Nota></div>
            </Cartao>
            <Cartao rotulo="Taxa por segmento">
              <CabecalhoCartao titulo="Taxa de recompensa por segmento" contexto={CTX} sub="Vale o segmento vigente em 01/10/2026 (congelado durante a campanha)" />
              <table className="w-full text-[14px]">
                <thead><tr className="text-left text-[13px] text-tinta-3"><th scope="col" className="border-b border-linha pb-2 font-medium"><Termo contexto={CTX}>Segmento</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX}>Multiplicador</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX}>Taxa</Termo></th><th scope="col" className="border-b border-linha pb-2 text-right font-medium"><Termo contexto={CTX}>Clientes</Termo></th></tr></thead>
                <tbody>{ORDEM.map((s) => (
                  <tr key={s}><td className="border-b border-linha py-2.5"><SeloSegmento codigo={s} /></td>
                    <td className="num border-b border-linha py-2.5 text-right">{MULT[s].toFixed(1).replace('.', ',')}x</td>
                    <td className="num border-b border-linha py-2.5 text-right">{pct(0.03 * MULT[s], 1)}</td>
                    <td className="num border-b border-linha py-2.5 text-right"><Link className="hover:underline" to={`/verbas/campanhas/${c.campanha_codigo}?segmento=${s}`}>{linhas.filter((l) => l.segmento_congelado === s).length}</Link></td></tr>
                ))}</tbody>
              </table>
            </Cartao>
          </section>
        )
      })}
      {contratos.map((c) => <CartaoContrato key={c.codigo} c={c} />)}
      <Nota>Campanhas de Mix e de inauguração de lojas aparecem aqui quando cadastradas; no seed da demo a campanha ativa do 4º tri é a Q4 Volume Premium.</Nota>
    </>
  )
}
