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
import { tr } from '@/lib/idioma'
import { BlocoEvidencias, BlocoRoi, BlocoSaida, PainelDecisao, excecaoContrato, passosDaAcao } from './acaoBlocos'

const GRUPO: Record<string, string> = {
  acordos: tr('Acordos Comerciais', 'Commercial Agreements'),
  promocao: tr('Promoção e Ativação', 'Promotion & Activation'),
  compensacoes: tr('Compensações Operacionais', 'Compensation Claims'),
}

function historico(d: DetalheAcao): { quando: string; texto: string; ordem: string }[] {
  const itens = [{ ordem: d.acao.criada_em, quando: dataCurta(d.acao.criada_em), texto: tr(`${d.acao.criada_por} criou a ação de ${brl(d.acao.valor)}`, `${d.acao.criada_por} created the ${brl(d.acao.valor)} action`) }]
  d.movimentos.filter((m) => m.tipo !== 'nc_emitida').forEach((m) => itens.push({ ordem: m.data, quando: dataCurta(m.data), texto: `${m.descricao}: ${brl(m.valor)} (${m.tipo === 'reserva' ? tr('saldo reservado', 'balance reserved') : m.tipo})` }))
  d.etapas.filter((e) => e.decidido_em).forEach((e) => itens.push({
    ordem: e.decidido_em as string, quando: dataCurta(e.decidido_em),
    texto: `${NOME_PAPEL[e.papel] ?? e.papel} ${e.status === 'aprovado' ? tr('aprovou', 'approved') : e.status === 'devolvido' ? tr('devolveu para ajuste', 'sent back for revision') : tr('reprovou', 'rejected')}${e.motivo ? `: “${e.motivo}”` : ''}`,
  }))
  d.etapas.filter((e) => e.status === 'pendente').forEach((e) => itens.push({ ordem: `${e.prazo}z`, quando: tr(`prazo ${dataCurta(e.prazo)}`, `due ${dataCurta(e.prazo)}`), texto: tr(`Na fila de ${NOME_PAPEL[e.papel] ?? e.papel}`, `In the ${NOME_PAPEL[e.papel] ?? e.papel} queue`) }))
  d.evidencias.filter((e) => e.enviada_em).forEach((e) => itens.push({ ordem: e.enviada_em as string, quando: dataCurta(e.enviada_em), texto: tr(`${e.item}: enviado (${e.status === 'validada' ? 'validado' : e.status === 'suspeita' ? 'suspeita' : 'em análise'})`, `${e.item}: sent (${e.status === 'validada' ? 'validated' : e.status === 'suspeita' ? 'suspicious' : 'under review'})`) }))
  d.extracoes.forEach((x) => itens.push({ ordem: x.data_corte, quando: dataCurta(x.data_corte), texto: tr(`Extraída para Operações na ${x.extracao} (${brl(x.valor)})`, `Extracted for Operations in ${x.extracao} (${brl(x.valor)})`) }))
  d.notas.forEach((n) => itens.push({ ordem: `${n.emissao}n`, quando: dataCurta(n.emissao), texto: n.situacao === 'emitida' ? tr(`Nota de crédito ${n.numero} emitida: ${brl(n.valor)}`, `Credit note ${n.numero} issued: ${brl(n.valor)}`) : tr(`NC recusada por Operações${n.motivo ? `: “${n.motivo}”` : ''}`, `Credit note rejected by Operations${n.motivo ? `: “${n.motivo}”` : ''}`) }))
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
      enviar.mutateAsync(codigo).then(() => avisar(tr(`${codigo} enviada para aprovação; o saldo foi reservado.`, `${codigo} sent for approval; the balance was reserved.`)))
        .catch((e: unknown) => avisar(e instanceof Error ? e.message : tr('Não foi possível enviar.', 'Could not send.'), { tom: 'erro' }))
    }}>{tr('Enviar para aprovação', 'Send for approval')}</Botao>
  )
}

export default function AcaoDetalhe() {
  const { codigo } = useParams()
  const perfil = usePerfil()
  const q = useDetalheAcao(codigo)
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading) return <Carregando />
  const d = q.data ? ocultarGeotag(q.data, veGeotagEvidencia(perfil.papel)) : null
  if (!d) return <EstadoVazio titulo={tr(`Ação ${codigo} não encontrada no seu escopo.`, `Action ${codigo} not found, or you do not have access to it.`)} texto={tr('Confira o código ou troque de perfil.', 'Check the code or switch profiles.')} />
  const a = d.acao
  const st = STATUS_ACAO[a.status] ?? { rotulo: a.status, tom: 'neutro' as const }
  const etapa = d.etapas.find((e) => e.status === 'pendente')
  const minhaVez = etapa?.papel === perfil.papel

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Verbas', 'Trade spend'), para: '/verbas/carteira' }, { rotulo: tr('Ações', 'Actions'), para: '/verbas/acoes' }, { rotulo: `${a.codigo} ${a.tipo_nome} ${a.cliente}` }]} />
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight tracking-[-0.028em]">{a.tipo_nome} · <Link to={`/clientes/${a.cliente_codigo}`} className="hover:underline">{a.cliente}</Link> · <Dica texto={explicar('Valor da ação no título', 'acoes')}><span className="num">{brl(a.valor)}</span></Dica></h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-tinta-2">
            <StatusBadge tom={st.tom} contexto="acoes">{st.rotulo}</StatusBadge>
            <Dica texto={explicar('Identificação da ação', 'acoes')}><span><span className="num">{a.codigo}</span> · {GRUPO[a.grupo]} · {tr('vendedor', 'sales rep')} {a.vendedor} · {data(a.inicio)} {tr('a', 'to')} {data(a.fim)}</span></Dica>
          </p>
          {minhaVez && <Dica texto={explicar('Sua aprovação', 'acoes')}><p className="mt-2 font-medium text-acento-forte">{tr('Sua aprovação é a próxima etapa.', 'Your approval is the next step.')}</p></Dica>}
          <Dica texto={explicar('Objetivo da ação', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">{tr('Objetivo', 'Objective')}: {a.objetivo}</p></Dica>
          {a.logica === 'L1' && <Dica texto={explicar('Linha de produto', 'acoes')}><p className="mt-1 text-[13px] text-tinta-3">{tr('Linha de produto', 'Product line')}: {a.familia_alvo ?? ROTULO_LOJA_TODA}</p></Dica>}
          {excecaoContrato(d) && <p className="mt-2"><StatusBadge tom="atencao" dica={explicar('Acima do saldo do contrato', 'acoes')}>{tr(`${a.tipo_nome} acima do saldo do contrato: com aprovação`, `${a.tipo_nome} exceeds the contract balance: approval required`)}</StatusBadge></p>}
        </div>
        {minhaVez && <PainelDecisao d={d} papel={perfil.papel} />}
        {a.status === 'rascunho' && criaAcao(perfil.papel) && <BotaoEnviar codigo={a.codigo} />}
      </header>

      <Cartao rotulo={tr('Etapas da ação', 'Action steps')}>
        <CabecalhoCartao titulo={tr('Etapas da ação', 'Action steps')} dica={explicar('Etapas da ação', 'acoes')} contexto="acoes" sub={a.caminho === 'C' || !a.caminho
          ? tr('O tipo define quem aprova; o valor acrescenta níveis (acima de R$ 20 mil, Gerente Sênior; acima de R$ 100 mil, Controller e Diretoria). Depois, ID de Operações, extração e NC.', 'The type sets who approves; the amount adds levels (above R$ 20K, Senior Manager; above R$ 100K, Controller and Leadership). Then Operations assigns an ID, the action is included in the weekly extraction, and a credit note is issued.')
          : `${CAMINHO[a.caminho].rotulo}: ${CAMINHO[a.caminho].texto}`} />
        <Stepper passos={passosDaAcao(d, perfil.papel)} />
      </Cartao>

      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-5">
          <Cartao rotulo={tr('Evidências', 'Evidence')}><CabecalhoCartao titulo={tr('Evidências', 'Evidence')} dica={explicar('Evidências', 'acoes')} contexto="acoes" /><BlocoEvidencias d={d} /></Cartao>
          <Cartao rotulo={tr('Saída para nota de crédito', 'Credit note status')}><CabecalhoCartao titulo={tr('Saída para nota de crédito', 'Credit note status')} dica={explicar('Saída para nota de crédito', 'acoes')} contexto="acoes" /><BlocoSaida d={d} /></Cartao>
        </div>
        <div className="flex flex-col gap-5">
          <Cartao rotulo="ROI"><CabecalhoCartao titulo={d.rois.some((r) => r.tipo === 'realizado') ? tr('ROI pós-evento', 'Post-event ROI') : tr('ROI previsto', 'Forecast ROI')} dica={explicar(d.rois.some((r) => r.tipo === 'realizado') ? 'ROI pós-evento' : 'ROI previsto', 'acoes')} contexto="acoes" /><BlocoRoi d={d} /></Cartao>
          <Cartao rotulo={tr('Histórico', 'History')}><CabecalhoCartao titulo={tr('Histórico', 'History')} dica={explicar('Histórico', 'acoes')} contexto="acoes" /><Timeline itens={historico(d)} /></Cartao>
        </div>
      </section>
    </>
  )
}
