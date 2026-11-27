/** Verbas · Acompanhamento da ação (6.10): "Em que pé está esta ação e o que falta?". */
import { Link, useParams } from 'react-router-dom'
import { Botao, CabecalhoCartao, Cartao, Carregando, EstadoVazio, Erro, StatusBadge, Stepper, Timeline } from '@/componentes/base'
import { CAMINHO, ROTULO_LOJA_TODA, STATUS_ACAO, ocultarGeotag, useDetalheAcao, type DetalheAcao } from '@/dados/acao'
import { veGeotagEvidencia } from '@/dados/evidencias'
import { brl, data, dataCurta } from '@/lib/formato'
import { NOME_PAPEL, criaAcao } from '@/lib/perfis'
import { supabase } from '@/lib/supabase'
import { useMutacaoInvalida } from '@/dados/consulta'
import { useAviso } from '@/shell/aviso'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { Dica } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { BlocoEvidencias, BlocoRoi, BlocoSaida, PainelDecisao, excecaoContrato, passosDaAcao } from './acaoBlocos'

const GRUPO: Record<string, string> = { acordos: 'Acordos Comerciais', promocao: 'Promoção e Ativação', compensacoes: 'Compensações Operacionais' }

function historico(d: DetalheAcao): { quando: string; texto: string; ordem: string }[] {
  const itens = [{ ordem: d.acao.criada_em, quando: dataCurta(d.acao.criada_em), texto: `${d.acao.criada_por} criou a ação de ${brl(d.acao.valor)}` }]
  d.movimentos.filter((m) => m.tipo !== 'nc_emitida').forEach((m) => itens.push({ ordem: m.data, quando: dataCurta(m.data), texto: `${m.descricao}: ${brl(m.valor)} (${m.tipo === 'reserva' ? 'saldo reservado' : m.tipo})` }))
  d.etapas.filter((e) => e.decidido_em).forEach((e) => itens.push({
    ordem: e.decidido_em as string, quando: dataCurta(e.decidido_em),
    texto: `${NOME_PAPEL[e.papel] ?? e.papel} ${e.status === 'aprovado' ? 'aprovou' : e.status === 'devolvido' ? 'devolveu para ajuste' : 'reprovou'}${e.motivo ? `: “${e.motivo}”` : ''}`,
  }))
  d.etapas.filter((e) => e.status === 'pendente').forEach((e) => itens.push({ ordem: `${e.prazo}z`, quando: `prazo ${dataCurta(e.prazo)}`, texto: `Na fila de ${NOME_PAPEL[e.papel] ?? e.papel}` }))
  d.evidencias.filter((e) => e.enviada_em).forEach((e) => itens.push({ ordem: e.enviada_em as string, quando: dataCurta(e.enviada_em), texto: `${e.item}: enviado (${e.status === 'validada' ? 'validado' : e.status === 'suspeita' ? 'suspeita' : 'em análise'})` }))
  d.extracoes.forEach((x) => itens.push({ ordem: x.data_corte, quando: dataCurta(x.data_corte), texto: `Extraída para Operações na ${x.extracao} (${brl(x.valor)})` }))
  d.notas.forEach((n) => itens.push({ ordem: `${n.emissao}n`, quando: dataCurta(n.emissao), texto: n.situacao === 'emitida' ? `Nota de crédito ${n.numero} emitida: ${brl(n.valor)}` : `NC recusada por Operações${n.motivo ? `: “${n.motivo}”` : ''}` }))
  return itens.sort((a, b) => a.ordem.localeCompare(b.ordem))
}

function BotaoEnviar({ codigo }: { codigo: string }) {
  const avisar = useAviso()
  const enviar = useMutacaoInvalida(async (c: string) => {
    const { data: r, error } = await supabase.rpc('fn_f4_enviar_acao', { p_codigo: c })
    if (error) throw new Error(error.message)
    return r as string
  })
  return (
    <Botao variante="primario" grande carregando={enviar.isPending} onClick={() => {
      enviar.mutateAsync(codigo).then(() => avisar(`${codigo} enviada para aprovação; o saldo foi reservado.`))
        .catch((e: unknown) => avisar(e instanceof Error ? e.message : 'Não foi possível enviar.', { tom: 'erro' }))
    }}>Enviar para aprovação</Botao>
  )
}

export default function AcaoDetalhe() {
  const { codigo } = useParams()
  const perfil = usePerfil()
  const q = useDetalheAcao(codigo)
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading) return <Carregando />
  const d = q.data ? ocultarGeotag(q.data, veGeotagEvidencia(perfil.papel)) : null
  if (!d) return <EstadoVazio titulo={`Ação ${codigo} não encontrada no seu escopo.`} texto="Confira o código ou troque de perfil." />
  const a = d.acao
  const st = STATUS_ACAO[a.status] ?? { rotulo: a.status, tom: 'neutro' as const }
  const etapa = d.etapas.find((e) => e.status === 'pendente')
  const minhaVez = etapa?.papel === perfil.papel

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Verbas', para: '/verbas/carteira' }, { rotulo: 'Ações', para: '/verbas/acoes' }, { rotulo: `${a.codigo} ${a.tipo_nome} ${a.cliente}` }]} />
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight tracking-[-0.028em]">{a.tipo_nome} · <Link to={`/clientes/${a.cliente_codigo}`} className="hover:underline">{a.cliente}</Link> · <Dica texto={explicar('Valor da ação no título', 'acoes')}><span className="num">{brl(a.valor)}</span></Dica></h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-tinta-2">
            <StatusBadge tom={st.tom} contexto="acoes">{st.rotulo}</StatusBadge>
            <Dica texto={explicar('Identificação da ação', 'acoes')}><span><span className="num">{a.codigo}</span> · {GRUPO[a.grupo]} · vendedor {a.vendedor} · {data(a.inicio)} a {data(a.fim)}</span></Dica>
          </p>
          {minhaVez && <Dica texto={explicar('Sua aprovação', 'acoes')}><p className="mt-2 font-medium text-acento-forte">Sua aprovação é a próxima etapa.</p></Dica>}
          <Dica texto={explicar('Objetivo da ação', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">Objetivo: {a.objetivo}</p></Dica>
          {a.logica === 'L1' && <Dica texto={explicar('Linha de produto', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">Linha de produto: {a.familia_alvo ?? ROTULO_LOJA_TODA}</p></Dica>}
          {excecaoContrato(d) && <p className="mt-2"><StatusBadge tom="atencao" dica={explicar('Acima do saldo do contrato', 'acoes')}>{a.tipo_nome} acima do saldo do contrato: com aprovação</StatusBadge></p>}
        </div>
        {minhaVez && <PainelDecisao d={d} papel={perfil.papel} />}
        {a.status === 'rascunho' && criaAcao(perfil.papel) && <BotaoEnviar codigo={a.codigo} />}
      </header>

      <Cartao rotulo="Etapas da ação">
        <CabecalhoCartao titulo="Etapas da ação" contexto="acoes" sub={a.caminho === 'C' || !a.caminho
          ? 'O tipo define quem aprova; o valor acrescenta níveis (acima de R$ 20 mil, Gerente Sênior; acima de R$ 100 mil, Controller e Diretoria). Depois, ID de Operações, extração e NC.'
          : `${CAMINHO[a.caminho].rotulo}: ${CAMINHO[a.caminho].texto}`} />
        <Stepper passos={passosDaAcao(d, perfil.papel)} />
      </Cartao>

      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-5">
          <Cartao rotulo="Evidências"><CabecalhoCartao titulo="Evidências" contexto="acoes" /><BlocoEvidencias d={d} /></Cartao>
          <Cartao rotulo="Saída para nota de crédito"><CabecalhoCartao titulo="Saída para nota de crédito" contexto="acoes" /><BlocoSaida d={d} /></Cartao>
        </div>
        <div className="flex flex-col gap-5">
          <Cartao rotulo="ROI"><CabecalhoCartao titulo={d.rois.some((r) => r.tipo === 'realizado') ? 'ROI pós-evento' : 'ROI previsto'} contexto="acoes" /><BlocoRoi d={d} /></Cartao>
          <Cartao rotulo="Histórico"><CabecalhoCartao titulo="Histórico" contexto="acoes" /><Timeline itens={historico(d)} /></Cartao>
        </div>
      </section>
    </>
  )
}
