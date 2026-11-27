/** Evidências do caso, por tipo de risco: a prova que sustenta (ou não) a decisão. */
import type { ReactNode } from 'react'
import { CabecalhoCartao, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, StatusBadge, TabelaSimples } from '@/componentes/base'
import {
  useBaseParalela, useEvidenciaDoCaso, useGeotagCaso, usePrebateCaso, useQuedaApuracao, type AnomaliaLinha,
} from '@/dados/auditoria'
import { STATUS_EV, useDetalheEvidencia, type EvidenciaLinha } from '@/dados/evidencias'
import { brlCheio, data, litros, mesAno, mesExtenso, pct } from '@/lib/formato'
import { HOJE, diasEntre, inicioDoMes } from '@/lib/datas'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'
import { FotoEvidencia } from '../evidencias/FotoEvidencia'
import { Par } from './comum'
import { MapaGeotag } from './MapaGeotag'

/** Limite da regra de base paralela: compra de base ÷ uso abaixo disso por 2 meses. */
const LIMITE_BASE = 0.9
const MESES_BASE = 4

function Estado({ carregando, erro, vazio, children }: { carregando: boolean; erro: unknown; vazio: boolean; children: ReactNode }) {
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (carregando) return <Carregando />
  if (vazio) return <EstadoVazio titulo={tr('Sem dados de origem visíveis', 'No visible source data')} texto={tr('O item de origem não está na sua carteira ou não foi encontrado.', 'The source item is not in your portfolio or was not found.')} />
  return <>{children}</>
}

/** Sinal de geotag: distância da foto até a loja, cidade e data contra a janela da ação. */
function Geotag({ a }: { a: AnomaliaLinha }) {
  const q = useGeotagCaso(a)
  const g = q.data?.[0]
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading) return <Carregando />
  if (!g) return <EstadoVazio titulo={tr('Sinal de geotag fora do seu perfil', 'Geotag signal not available for your profile')}
    texto={tr('A leitura da geotag aparece só para os perfis de controle (Controller, Diretoria, Gerente Sênior e Finanças).', 'The geotag reading is shown only to control profiles (Controller, Leadership, Senior Manager and Finance).')} />
  return (
    <div className="flex flex-col gap-4">
      <MapaGeotag g={g} />
      <p className="text-[14px]">{g.motivo ? tr(`Sinal: ${g.motivo}.`, `Signal: ${g.motivo}.`) : tr('A foto confere com a loja e com a janela da ação.', 'The photo matches the store and the action window.')}
        {' '}{tr('O cliente e o vendedor não veem este sinal; quem decide é o Controller.', 'The customer and the sales rep do not see this signal; the Controller decides.')}</p>
    </div>
  )
}

function LadoFoto({ x, titulo }: { x: EvidenciaLinha; titulo: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[14px] text-tinta-2"><Termo contexto="auditoria">{titulo}</Termo></h3>
      <FotoEvidencia id={x.id} item={x.item} enviadoPor={x.enviado_por} caminho={x.arquivo_path} hash={x.hash_imagem} rotulo={tr(`Foto da ${x.acao_codigo}`, `Photo for ${x.acao_codigo}`)} semLegenda />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
        <Par rotulo={tr('Cliente', 'Customer')}><b>{x.cliente}</b></Par>
        <Par rotulo={tr('Ação', 'Action')}>{x.acao_codigo} · {brlCheio(x.valor)}</Par>
        <Par rotulo={tr('Loja em', 'Store in')}>{x.cidade_loja}; {tr('foto em', 'photo in')} {x.cidade_foto ?? tr('n/d', 'n/a')}</Par>
        <Par rotulo={tr('Vendedor', 'Sales rep')}>{x.vendedor}</Par>
        <Par rotulo={tr('Assinatura', 'Signature')}><span className="num">{x.hash_imagem ? x.hash_imagem.slice(0, 8) : tr('n/d', 'n/a')}</span></Par>
        <Par rotulo={tr('Nota', 'Score')}><span className="num">{x.nota_conformidade ?? tr('n/d', 'n/a')}/100</span></Par>
        <Par rotulo={tr('Situação', 'Status')}><StatusBadge tom={STATUS_EV[x.status]?.tom ?? 'neutro'} contexto="auditoria-ev">{STATUS_EV[x.status]?.rotulo ?? x.status}</StatusBadge></Par>
      </dl>
    </div>
  )
}

/** Fotos lado a lado, com os componentes e a leitura da Central de Evidências. */
function Fotos({ a }: { a: AnomaliaLinha }) {
  const id = useEvidenciaDoCaso(a)
  const det = useDetalheEvidencia(id.data ?? null)
  const carregando = id.isLoading || (id.data != null && det.isLoading)
  const e = det.data?.ev
  const g = det.data?.gemea ?? null
  return (
    <Estado carregando={carregando} erro={id.error ?? det.error} vazio={!e}>
      {e && (
        <>
          {g ? (
            <>
              <p className="mb-4 text-[14px]">{EN
                ? <>The same image (signature <span className="num">{e.hash_imagem?.slice(0, 8)}</span>) appears in {g.acao_codigo} ({g.cliente}){g.vendedor !== e.vendedor ? ', with different sales reps on the two actions' : ''}.</>
                : <>A mesma imagem (assinatura <span className="num">{e.hash_imagem?.slice(0, 8)}</span>) aparece na {g.acao_codigo} ({g.cliente}){g.vendedor !== e.vendedor ? ', com vendedores diferentes nas duas ações' : ''}.</>}</p>
              <div className="grid gap-6 md:grid-cols-2">
                <LadoFoto x={e} titulo={tr('Esta ação', 'This action')} />
                <LadoFoto x={g} titulo={tr('Outra ação', 'Other action')} />
              </div>
            </>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <LadoFoto x={e} titulo={tr('Evidência do caso', 'Case evidence')} />
              <div className="text-[14px]">
                <p className="text-tinta-2"><Termo contexto="auditoria">{tr('Motivo registrado na Central de Evidências', 'Reason recorded in the Evidence Center')}</Termo></p>
                <p className="mt-2 rounded-md bg-superficie-2 p-3">{e.motivo ? `“${e.motivo}”` : tr('Sem motivo registrado.', 'No reason recorded.')}</p>
              </div>
            </div>
          )}
          <div className="mt-4"><LinkAcento para={`/evidencias/${e.id}`}>{tr('Abrir na Central de Evidências', 'Open in the Evidence Center')}</LinkAcento></div>
        </>
      )}
    </Estado>
  )
}

/** Queda depois da apuração: o cliente comprou para bater a meta e o mês seguinte despencou. */
function Queda({ a }: { a: AnomaliaLinha }) {
  const q = useQuedaApuracao(a)
  const d = q.data
  const ap = d?.apuracao
  const variacao = d && d.litros_ano_anterior > 0 ? d.litros_mes / d.litros_ano_anterior - 1 : null
  return (
    <Estado carregando={q.isLoading} erro={q.error} vazio={!ap}>
      {ap && d && (
        <>
          <TabelaSimples contexto="auditoria-queda" cabecalho={[tr('Conta', 'Calculation'), tr('Valor', 'Value')]} linhas={[
            [<Dica key="ap" texto={explicar('Apurado em', 'auditoria-queda')}><span>{tr(`Apurado em ${data(ap.apurada_em)}`, `Measured on ${data(ap.apurada_em)}`)}</span></Dica>, litros(ap.litros_realizados)],
            [tr('Atingimento da meta', 'Target attainment'), pct(ap.atingimento, 1)],
            [<Dica key="rb" texto={explicar('Rebate apurado', 'auditoria-queda')}><span>{tr(`Rebate apurado (${pct(ap.taxa_efetiva, 1)} × ${brlCheio(ap.faturamento)})`, `Rebate earned (${pct(ap.taxa_efetiva, 1)} × ${brlCheio(ap.faturamento)})`)}</span></Dica>, brlCheio(ap.valor_verba)],
            [<Dica key="lm" texto={explicar('Litros no mês seguinte', 'auditoria-queda')}><span>{d.mes ? tr(`Litros em ${mesExtenso(d.mes)}`, `Liters in ${mesExtenso(d.mes)}`) : tr('Litros no mês seguinte', 'Liters in the following month')}</span></Dica>, litros(d.litros_mes)],
            [<Dica key="la" texto={explicar('Mesmo mês do ano anterior', 'auditoria-queda')}><span>{d.mes ? tr(`Litros no mesmo mês de ${Number(d.mes.slice(0, 4)) - 1}`, `Liters in the same month of ${Number(d.mes.slice(0, 4)) - 1}`) : tr('Mesmo mês do ano anterior', 'Same month last year')}</span></Dica>, litros(d.litros_ano_anterior)],
            [tr('Variação', 'Change'), variacao === null ? tr('n/d', 'n/a') : pct(variacao, 1, true)],
          ]} />
          <p className="mt-4 text-[14px]">{EN
            ? <>The month after measurement came in {variacao === null ? 'with no comparison base against' : <b>{pct(Math.abs(variacao), 1)} below</b>} the same month last year: a sign of pull-forward (forward buying) to hit the target.</>
            : <>O mês seguinte à apuração ficou {variacao === null ? 'sem base de comparação' : <b>{pct(Math.abs(variacao), 1)} abaixo</b>} do mesmo mês do ano anterior: sinal de compra antecipada para bater a meta.</>}</p>
          {d.extracao && <p className="mt-2 text-[14px]">{d.extracao.situacao === 'nc_emitida'
            ? tr(`A nota de crédito já foi emitida (extração ${d.extracao.codigo}).`, `The credit note has already been issued (extraction ${d.extracao.codigo}).`)
            : tr(`O rebate está na extração ${d.extracao.codigo} de ${data(d.extracao.data_corte)}, aguardando a NC: dá para reter antes da emissão.`,
              `The rebate is in extraction ${d.extracao.codigo} from ${data(d.extracao.data_corte)}, waiting for the credit note: it can be put on hold before issuance.`)}</p>}
        </>
      )}
    </Estado>
  )
}

/** Marcação do Controller no clawback (P1). */
const MARCACAO: Record<string, string> = {
  clawback_aberto: tr('aguardando a marcação do Controller', 'awaiting repayment update'), nao_devolvido: tr('marcado como não devolvido', 'recorded as not repaid'),
  devolvido_parcial: tr('marcado como devolvido em parte', 'recorded as partially repaid'), devolvido: tr('marcado como devolvido', 'recorded as repaid'),
}

function Prebate({ a }: { a: AnomaliaLinha }) {
  const q = usePrebateCaso(a)
  const p = q.data
  const dias = p?.clawback_aberto_em ? diasEntre(p.clawback_aberto_em, HOJE) : null
  return (
    <Estado carregando={q.isLoading} erro={q.error} vazio={!p}>
      {p && (
        <>
          <TabelaSimples contexto="auditoria-prebate" cabecalho={[tr('Conta', 'Calculation'), tr('Valor', 'Value')]} linhas={[
            [tr('Adiantado', 'Advance paid'), brlCheio(p.adiantado)],
            [<Dica key="at" texto={explicar('Atingimento', 'auditoria-prebate')}><span>{tr(`Atingimento (${litros(p.realizado_litros)} de ${litros(p.meta_litros)})`, `Attainment (${litros(p.realizado_litros)} of ${litros(p.meta_litros)})`)}</span></Dica>, pct(p.atingimento, 1)],
            [tr('Ganho pelo realizado', 'Earned on actuals'), brlCheio(p.ganho)],
            [tr('Saldo a devolver', 'Balance to recover'), brlCheio(p.saldo_devolver)],
            [tr('Já devolvido', 'Already repaid'), brlCheio(p.valor_devolvido)],
          ]} />
          {EN ? (
            <p className="mt-4 text-[14px]">Period from {data(p.inicio)} to {data(p.fim)}. Clawback opened on {data(p.clawback_aberto_em)}
              {dias !== null && <>, <b>{dias} {dias === 1 ? 'day' : 'days'} ago</b></>}; {MARCACAO[p.status] ?? p.status}{p.marcado_em ? ` on ${data(p.marcado_em)} by ${p.marcado_por ?? 'n/a'}` : ''}. The return happens outside the portal.</p>
          ) : (
            <p className="mt-4 text-[14px]">Período de {data(p.inicio)} a {data(p.fim)}. Devolução (clawback) aberta em {data(p.clawback_aberto_em)}
              {dias !== null && <>, <b>há {dias} dias</b></>}; {MARCACAO[p.status] ?? p.status}{p.marcado_em ? ` em ${data(p.marcado_em)} por ${p.marcado_por ?? 'n/d'}` : ''}. A devolução acontece fora do portal.</p>
          )}
          {a.acao_codigo && <div className="mt-2"><LinkAcento para={`/verbas/prebates?painel=${a.acao_codigo}`}>{tr('Ver o prebate em Verbas', 'View the prebate in Trade Spend')}</LinkAcento></div>}
        </>
      )}
    </Estado>
  )
}

function BaseParalela({ a }: { a: AnomaliaLinha }) {
  const desde = inicioDoMes(HOJE, -MESES_BASE)
  const q = useBaseParalela(a, desde)
  const meses = (q.data ?? []).filter((m) => m.mes < inicioDoMes(HOJE))
  const razao = (m: (typeof meses)[number]) => (m.litros_tingidos > 0 ? Number(m.litros_base_comprados ?? 0) / Number(m.litros_tingidos) : null)
  const pago = meses.filter((m) => { const r = razao(m); return r !== null && r < LIMITE_BASE }).reduce((s, m) => s + Number(m.valor_pago_industria), 0)
  return (
    <Estado carregando={q.isLoading} erro={q.error} vazio={meses.length === 0}>
      <TabelaSimples contexto="auditoria-base" cabecalho={[tr('Mês', 'Month'), tr('Base comprada', 'Base purchased'), tr('Litros tingidos', 'Liters tinted'), tr('Compra ÷ uso', 'Purchase ÷ use'), tr('Ressarcimento pago', 'Reimbursement paid')]} linhas={meses.map((m) => {
        const r = razao(m)
        return [mesAno(m.mes), litros(m.litros_base_comprados ?? 0), litros(m.litros_tingidos), r === null ? tr('n/d', 'n/a') : tr(`${r.toFixed(2).replace('.', ',')}${r < LIMITE_BASE ? ' (abaixo de 0,90)' : ''}`, `${r.toFixed(2)}${r < LIMITE_BASE ? ' (below 0.90)' : ''}`), brlCheio(m.valor_pago_industria)]
      })} />
      <p className="mt-4 text-[14px]">{tr('A máquina tinge mais do que a loja compra de base da Veltra: sinal de base de outra marca. Ressarcimento pago nos meses abaixo de 0,90', 'The machine tints more than the store buys in Veltra base: a sign of another brand\'s base. Reimbursement paid in the months below 0.90')}: <b>{brlCheio(pago)}</b>.</p>
      {a.maquina_codigo && <div className="mt-2"><LinkAcento para={`/maquinas/${a.maquina_codigo}`}>{tr('Abrir a ficha da', 'Open the record for')} {a.maquina_codigo}</LinkAcento></div>}
    </Estado>
  )
}

const TITULO: Record<AnomaliaLinha['tipo'], string> = {
  geotag_distante: tr('Onde e quando a foto foi tirada', 'Where and when the photo was taken'),
  evidencia_repetida: tr('A mesma foto em duas ações', 'The same photo in two actions'),
  queda_apos_apuracao: tr('Apuração e o mês seguinte', 'Measurement and the following month'),
  prebate_sem_devolucao: tr('Prebate e saldo a devolver', 'Prebate and balance to recover'),
  base_paralela: tr('Compra de base ÷ uso da máquina', 'Base purchase ÷ machine use'),
  evidencia_invalida: tr('Evidência recusada', 'Rejected evidence'),
}

/** No caso de foto repetida, a geotag também conta (Tinta Viva: foto de Campinas a 78 km). */
function GeotagSeHouver({ a }: { a: AnomaliaLinha }) {
  const q = useGeotagCaso(a)
  const g = q.data?.[0]
  if (!g || !(g.longe || g.fora_janela)) return null
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[14px]"><Termo contexto="auditoria">{tr('A geotag da foto também não confere', 'The photo geotag does not match either')}</Termo></h3>
      <MapaGeotag g={g} />
    </div>
  )
}

export function EvidenciasCaso({ a }: { a: AnomaliaLinha }) {
  return (
    <Cartao rotulo={tr('Evidências do caso', 'Case evidence')}>
      <CabecalhoCartao titulo={TITULO[a.tipo]} contexto="auditoria" sub={tr('Dados das tabelas de origem', 'Data from the source tables')} />
      {a.tipo === 'geotag_distante' && <Geotag a={a} />}
      {(a.tipo === 'evidencia_repetida' || a.tipo === 'evidencia_invalida' || a.tipo === 'geotag_distante') && (
        <div className={a.tipo === 'geotag_distante' ? 'mt-6 border-t border-linha pt-5' : undefined}><Fotos a={a} /></div>
      )}
      {a.tipo === 'evidencia_repetida' && <div className="mt-6 border-t border-linha pt-5"><GeotagSeHouver a={a} /></div>}
      {a.tipo === 'queda_apos_apuracao' && <Queda a={a} />}
      {a.tipo === 'prebate_sem_devolucao' && <Prebate a={a} />}
      {a.tipo === 'base_paralela' && <BaseParalela a={a} />}
    </Cartao>
  )
}
