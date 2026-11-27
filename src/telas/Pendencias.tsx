/** Central de Pendências (6.5): "O que depende de mim e o que vence primeiro?". */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import {
  Abas, BadgePrazo, Botao, CabecalhoPagina, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, ParRoi, StatusBadge, cx,
} from '@/componentes/base'
import { Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { usePendenciasPerfil, type AcaoFila, type EvidenciaFila, } from '@/dados/pendencias'
import { STATUS_ACAO, STATUS_EVIDENCIA, useDecidir, useDetalheAcao } from '@/dados/acao'
import type { PendenciaAprovacao } from '@/dados/consulta'
import { STATUS_CAMPANHA, type AprovacaoCampanha, type CampanhaP1 } from './verbas/campanhaDados'
import { PainelCampanha } from './verbas/CampanhaFluxo'
import { brl, dataCurta, pct } from '@/lib/formato'
import { explicar } from '@/lib/glossario'
import { prazoSla } from '@/lib/datas'
import { NOME_PAPEL } from '@/lib/perfis'
import { metricaLegivel, nomeLogica } from '@/lib/logicas'
import { usePerfil } from '@/lib/sessao'
import { tr } from '@/lib/idioma'
import { useAviso } from '@/shell/aviso'
import { ListaAlertas, metricaPrevista } from './inicio/blocos'
import { BlocoEvidencias, LinkSimulador, PainelDecisao, passosDaAcao } from './verbas/acaoBlocos'
import { FaixaRoi } from './verbas/PrevisaoRoi'

type Tipo = 'aprovacao' | 'campanha' | 'alerta' | 'evidencia'
const LIMITE_LOTE = 100_000 // [proposta] aprovação em lote só abaixo de R$ 100 mil
/** Id do texto sr-only ligado às linhas clicáveis (aria-describedby). */
const DICA_LINHA = 'pendencias-dica-linha'

function ehPendencia(x: PendenciaAprovacao | AcaoFila): x is PendenciaAprovacao {
  return 'prazo' in x && 'papel' in x
}

function PainelAcao({ codigo, aoFechar, proximo }: { codigo: string; aoFechar: () => void; proximo: (atual: string) => void }) {
  const perfil = usePerfil()
  const q = useDetalheAcao(codigo)
  const d = q.data
  const passos = d ? passosDaAcao(d, perfil.papel) : []
  const prev = d?.rois.find((r) => r.tipo === 'previsto')
  const etapa = d?.etapas.find((e) => e.status === 'pendente')
  return (
    <PainelLateral aberto aoFechar={aoFechar}
      titulo={d ? <><span className="num whitespace-nowrap">{d.acao.codigo}</span> · {d.acao.tipo_nome} · <span className="num whitespace-nowrap">{brl(d.acao.valor)}</span></> : codigo}
      sub={d ? `${d.acao.cliente} · ${tr('vendedor', 'sales rep')} ${d.acao.vendedor}${etapa ? ` · ${prazoSla(etapa.prazo).texto}` : ''}` : undefined}
      rodape={d ? (
        <div className="flex w-full flex-col gap-3">
          <PainelDecisao d={d} papel={perfil.papel} compacta aoDecidir={() => proximo(d.acao.codigo)} />
          <LinkAcento para={`/verbas/acoes/${d.acao.codigo}`}>{tr('Abrir página completa', 'Open full page')}</LinkAcento>
        </div>
      ) : undefined}>
      {q.error ? <Erro mensagem={(q.error as Error).message} /> : q.isLoading ? <Carregando /> : !d ? <EstadoVazio titulo={tr(`Ação ${codigo} fora do seu escopo ou inexistente.`, `Action ${codigo} is outside your scope or does not exist.`)} /> : (
        <>
          <section aria-label={tr('Etapas de aprovação', 'Approval steps')}>
            <h3 className="mb-3 text-[14px]"><Termo contexto="claims-pendencias" dica={explicar('Etapas de aprovação', 'claims-pendencias')}>{tr('Etapas de aprovação', 'Approval steps')}</Termo></h3>
            <ol className="flex flex-col gap-2">
              {passos.map((p, i) => (
                <li key={i} className="flex items-center gap-3 text-[14px]">
                  <span className={cx('grid h-6 w-6 flex-none place-items-center rounded-full text-[12px] font-semibold',
                    p.estado === 'feito' && 'bg-tinta text-papel', p.estado === 'atual' && 'bg-acento text-white',
                    p.estado === 'futuro' && 'bg-superficie text-tinta-3 shadow-[inset_0_0_0_2px_var(--c-linha)]', p.estado === 'recusado' && 'bg-critico text-white')}>
                    {p.estado === 'feito' ? <Check aria-hidden className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={cx('flex-1', p.estado === 'atual' && 'font-semibold text-acento-forte')}>{p.titulo} <span className="font-normal text-tinta-2">· {p.detalhe}</span></span>
                  {p.selo}
                </li>
              ))}
            </ol>
          </section>
          <section aria-label={tr('ROI previsto', 'Forecast ROI')}>
            <h3 className="mb-3 text-[14px]"><Termo contexto="claims-pendencias" dica={explicar(prev ? 'ROI previsto' : 'Métrica prevista', 'claims-pendencias')}>{prev ? tr('ROI previsto', 'Forecast ROI') : tr('Métrica prevista', 'Expected metric')}</Termo></h3>
            {d.previsao ? <FaixaRoi p={d.previsao} rodape={<LinkSimulador acao={d.acao} />} />
              : prev ? <ParRoi ingenuo={pct(prev.roi_ingenuo, 0, true)} liquido={pct(prev.roi_liquido, 0, true)} />
              : <p className="text-[14px]">{metricaLegivel(d.acao.metrica_prevista)} <span className="text-tinta-3">({tr('como é medida', 'how it is measured')}: {nomeLogica(d.acao.logica)})</span></p>}
            {d.acao.tipo_verba === 'PREBATE' && (
              <p className="mt-3 text-[13px]">{d.acao.clausula_devolucao ? <StatusBadge tom="ok" icone={Check} contexto="claims-pendencias" dica={explicar('Contrato com cláusula de devolução', 'claims-pendencias')}>{tr('Contrato com cláusula de devolução', 'Contract with refund clause')}</StatusBadge> : <StatusBadge tom="critico" contexto="claims-pendencias" dica={explicar('Sem cláusula de devolução', 'claims-pendencias')}>{tr('Sem cláusula de devolução', 'No refund clause')}</StatusBadge>}</p>
            )}
          </section>
          <section aria-label={tr('Evidências', 'Evidence')}><h3 className="mb-3 text-[14px]"><Termo contexto="claims-pendencias" dica={explicar('Evidências', 'claims-pendencias')}>{tr('Evidências', 'Evidence')}</Termo></h3><BlocoEvidencias d={d} /></section>
        </>
      )}
    </PainelLateral>
  )
}

/** Etapa da linha: quem decide agora; rascunho devolvido mostra "Com você", a data e o motivo de quem devolveu. */
function CelulaEtapa({ i, etapa }: { i: PendenciaAprovacao | AcaoFila; etapa: string | null }) {
  if (etapa) return <>{NOME_PAPEL[etapa] ?? etapa}</>
  if (ehPendencia(i)) return <span className="text-tinta-3">{tr('Sem etapa', 'No step')}</span>
  if (i.status !== 'rascunho') return <>{STATUS_ACAO[i.status]?.rotulo ?? i.status}</>
  return (
    <span className="block min-w-[14rem]">
      <Termo contexto="claims-pend-aprov" dica={explicar('Com você', 'claims-pend-aprov')} className="font-semibold">{tr('Com você', 'With you')}</Termo>
      {i.devolvida_em ? <> · {tr('devolvida em', 'sent back on')} <span className="num">{dataCurta(i.devolvida_em)}</span></> : tr(' · rascunho', ' · draft')}
      {i.motivo_devolucao && (
        <span title={i.motivo_devolucao} className="mt-0.5 line-clamp-2 max-w-[22rem] text-[12px] text-tinta-2">
          {i.devolvida_por ? `${NOME_PAPEL[i.devolvida_por] ?? i.devolvida_por}: ` : ''}{i.motivo_devolucao}
        </span>
      )}
    </span>
  )
}

function TabelaAprovacoes({ itens, aoAbrir, papel }: { itens: (PendenciaAprovacao | AcaoFila)[]; aoAbrir: (codigo: string) => void; papel: string }) {
  const [sel, setSel] = useState<string[]>([])
  const decidir = useDecidir()
  const avisar = useAviso()
  const elegiveis = itens.filter((i) => ehPendencia(i) && Number(i.valor) < LIMITE_LOTE).map((i) => i.codigo)
  async function aprovarLote() {
    const alvo = sel.filter((c) => elegiveis.includes(c))
    const feitos: string[] = []
    try {
      for (const c of alvo) {
        await decidir.mutateAsync({ codigo: c, decisao: 'aprovar' })
        feitos.push(c)
      }
      avisar(tr(`${feitos.length} ${feitos.length === 1 ? 'ação aprovada' : 'ações aprovadas'} em lote.`, `${feitos.length} ${feitos.length === 1 ? 'action' : 'actions'} approved in bulk.`))
    } catch (e) {
      avisar(tr(
        `${feitos.length} de ${alvo.length} aprovadas. ${e instanceof Error ? e.message : 'Falha na aprovação em lote.'}`,
        `${feitos.length} of ${alvo.length} approved. ${e instanceof Error ? e.message : 'Bulk approval failed.'}`,
      ), { tom: 'erro' })
    } finally {
      setSel((s) => s.filter((c) => !feitos.includes(c)))
    }
  }
  if (itens.length === 0) return <EstadoVazio titulo={tr('Nenhuma aprovação na sua etapa.', 'Nothing is waiting for your approval.')} texto={tr('Quando uma ação chegar até você, ela aparece aqui ordenada pelo prazo do SLA.', 'When an action reaches you, it shows up here sorted by SLA due date.')} />
  return (
    <>
      {papel !== 'vendedor' && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-superficie-2 px-4 py-2.5 text-[13px]">
          <span className="num font-semibold">{sel.length} {tr(sel.length === 1 ? 'selecionado' : 'selecionados', 'selected')}</span>
          <Botao variante="primario" disabled={sel.length === 0} carregando={decidir.isPending} onClick={() => void aprovarLote()}>{tr('Aprovar selecionados', 'Approve selected')}</Botao>
          <span className="text-tinta-3">{tr('Aprovação em lote só para itens abaixo de R$ 100 mil; acima disso, abra o item.', 'Bulk approval only for items under R$ 100K; above that, open the item.')}</span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[14px]" aria-label={tr('Aprovações', 'Approvals')}>
          <thead><tr className="text-left text-[13px] text-tinta-3">
            {papel !== 'vendedor' && <th scope="col" className="w-12 border-b border-linha pb-3"><span className="sr-only">{tr('Selecionar', 'Select')}</span></th>}
            <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Item', 'claims-pend-aprov')}>{tr('Item', 'Item')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Cliente', 'claims-pend-aprov')}>{tr('Cliente', 'Customer')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Tipo', 'claims-pend-aprov')}>{tr('Tipo', 'Type')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 text-right font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Valor', 'claims-pend-aprov')}>{tr('Valor', 'Amount')}</Termo></th>
            <th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Retorno esperado', 'claims-pend-aprov')}>{tr('Retorno esperado', 'Forecast ROI')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Etapa', 'claims-pend-aprov')}>{tr('Etapa', 'Step')}</Termo></th>
            <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="claims-pend-aprov" dica={explicar('Prazo', 'claims-pend-aprov')}>{tr('Prazo', 'Due date')}</Termo></th>
          </tr></thead>
          <tbody>
            {itens.map((i) => {
              const prazo = ehPendencia(i) ? i.prazo : i.etapa_prazo
              const etapa = ehPendencia(i) ? i.papel : i.etapa_papel
              const pode = elegiveis.includes(i.codigo)
              return (
                <tr key={i.codigo} tabIndex={0} aria-describedby={DICA_LINHA} onClick={() => aoAbrir(i.codigo)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); aoAbrir(i.codigo) } }}
                  className={cx('cursor-pointer hover:bg-[#FCFBF9]', prazo && prazoSla(prazo).nivel === 'critico' && 'shadow-[inset_3px_0_0_var(--c-critico)]')}>
                  {papel !== 'vendedor' && (
                    <td className="border-b border-linha py-3.5 pl-2 pr-4" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={tr(`Selecionar ${i.codigo}`, `Select ${i.codigo}`)} disabled={!pode} checked={sel.includes(i.codigo)}
                        onChange={(e) => setSel((s) => (e.target.checked ? [...s, i.codigo] : s.filter((x) => x !== i.codigo)))} className="h-6 w-6 accent-[#A94A24]" />
                    </td>
                  )}
                  <td className="num border-b border-linha py-3.5 font-semibold">{i.codigo}</td>
                  <td className="border-b border-linha px-3 py-3.5">{i.cliente}</td>
                  <td className="border-b border-linha px-3 py-3.5">{i.tipo_nome}</td>
                  <td className="num border-b border-linha px-3 py-3.5 text-right font-semibold">{brl(i.valor)}</td>
                  <td className="border-b border-linha px-3 py-3.5">{ehPendencia(i) ? metricaPrevista(i) : (i.roi_prev_liquido !== null ? tr(`${pct(i.roi_prev_liquido, 0, true)} de ROI líquido`, `${pct(i.roi_prev_liquido, 0, true)} net ROI`) : i.metrica_prevista ? metricaLegivel(i.metrica_prevista) : <span className="text-tinta-3">{tr('sem previsão', 'no forecast')}</span>)}</td>
                  <td className="border-b border-linha px-3 py-3.5"><CelulaEtapa i={i} etapa={etapa} /></td>
                  <td className="border-b border-linha py-3.5">{prazo ? <BadgePrazo {...prazoSla(prazo)} /> : <span className="whitespace-nowrap text-tinta-3">{!ehPendencia(i) && i.status === 'rascunho' ? tr('Ajustar e reenviar', 'Revise and resubmit') : tr('Sem prazo', 'No due date')}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

function TabelaEvidencias({ itens, aoAbrir }: { itens: EvidenciaFila[]; aoAbrir: (codigo: string) => void }) {
  if (itens.length === 0) return <EstadoVazio titulo={tr('Nenhuma evidência para você agora.', 'No evidence for you right now.')} />
  return (
    <table className="w-full text-[14px]" aria-label={tr('Evidências', 'Evidence')}>
      <thead><tr className="text-left text-[13px] text-tinta-3">
        <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="claims-pend-evidencia" dica={explicar('Ação', 'claims-pend-evidencia')}>{tr('Ação', 'Action')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-evidencia" dica={explicar('Cliente', 'claims-pend-evidencia')}>{tr('Cliente', 'Customer')}</Termo></th>
        <th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-evidencia" dica={explicar('Item', 'claims-pend-evidencia')}>{tr('Item', 'Item')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-evidencia" dica={explicar('Situação', 'claims-pend-evidencia')}>{tr('Situação', 'Status')}</Termo></th>
        <th scope="col" className="border-b border-linha pb-3 text-right font-medium"><Termo contexto="claims-pend-evidencia" dica={explicar('Valor da ação', 'claims-pend-evidencia')}>{tr('Valor da ação', 'Action amount')}</Termo></th>
        <th scope="col" className="border-b border-linha pb-3 pl-3 font-medium"><span className="sr-only">{tr('Abrir na Central de Evidências', 'Open in Evidence Center')}</span></th>
      </tr></thead>
      <tbody>
        {itens.map((e) => {
          const st = STATUS_EVIDENCIA[e.status] ?? { rotulo: e.status, tom: 'neutro' as const }
          return (
            <tr key={e.id} tabIndex={0} aria-describedby={DICA_LINHA} onClick={() => e.acao && aoAbrir(e.acao.codigo)} onKeyDown={(k) => { if (k.target === k.currentTarget && (k.key === 'Enter' || k.key === ' ') && e.acao) { k.preventDefault(); aoAbrir(e.acao.codigo) } }}
              className={cx('cursor-pointer hover:bg-[#FCFBF9]', e.status === 'suspeita' && 'bg-critico-bg/50')}>
              <td className="num border-b border-linha py-3.5 font-semibold">{e.acao?.codigo}</td>
              <td className="border-b border-linha px-3 py-3.5">{e.acao?.cliente?.nome_fantasia}</td>
              <td className="border-b border-linha px-3 py-3.5">{e.item}{e.nota_conformidade !== null && <span className="text-tinta-3"> · {tr('nota', 'score')} {e.nota_conformidade}/100</span>}</td>
              <td className="border-b border-linha px-3 py-3.5"><StatusBadge tom={st.tom} contexto="claims-pend-evidencia" dica={e.status === 'suspeita' ? explicar('suspeita: foto repetida', 'claims-pend-evidencia') : undefined}>{e.status === 'suspeita' ? tr('suspeita: foto repetida', 'suspicious: duplicate photo') : st.rotulo}</StatusBadge></td>
              <td className="num border-b border-linha py-3.5 text-right">{brl(e.acao?.valor)}{Number(e.valor_retido) > 0 && <Termo dica={explicar('Valor retido', 'claims-evidencia')} className="block text-[12px] text-critico">{brl(e.valor_retido)} {tr('retidos', 'on hold')}</Termo>}</td>
              <td className="border-b border-linha py-3.5 pl-3 text-right" onClick={(ev) => ev.stopPropagation()}><Link to={`/evidencias/${e.id}`} className="link-acento whitespace-nowrap text-[13px]">{e.status === 'suspeita' ? tr('Comparar fotos', 'Compare photos') : tr('Analisar', 'Review')}</Link></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function ehAprovacaoCampanha(x: AprovacaoCampanha | CampanhaP1): x is AprovacaoCampanha {
  return 'etapa_rotulo' in x
}

/** Campanhas esperando a etapa do perfil (aprovadores) e as próprias, acompanhadas por quem cria (Trade ou RGM). */
function TabelaCampanhas({ itens, aoAbrir }: { itens: (AprovacaoCampanha | CampanhaP1)[]; aoAbrir: (codigo: string) => void }) {
  if (itens.length === 0) return <EstadoVazio titulo={tr('Nenhuma campanha esperando você.', 'No campaigns waiting on you.')}
    texto={tr('Campanhas enviadas por Trade Marketing ou RGM aparecem aqui até a sua etapa ser decidida; as que você criou, até serem publicadas.', 'Campaigns sent by Trade Marketing or RGM appear here until you decide on them. Campaigns you created appear here until they are published.')} />
  return (
    <table className="w-full text-[14px]" aria-label={tr('Campanhas', 'Campaigns')}>
      <thead><tr className="text-left text-[13px] text-tinta-3">
        <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="claims-pend-campanha" dica={explicar('Campanha', 'claims-pend-campanha')}>{tr('Campanha', 'Campaign')}</Termo></th><th scope="col" className="border-b border-linha px-3 pb-3 font-medium"><Termo contexto="claims-pend-campanha" dica={explicar('Etapa', 'claims-pend-campanha')}>{tr('Etapa', 'Step')}</Termo></th>
        <th scope="col" className="border-b border-linha pb-3 font-medium"><Termo contexto="claims-pend-campanha" dica={explicar('Prazo', 'claims-pend-campanha')}>{tr('Prazo', 'Due date')}</Termo></th>
      </tr></thead>
      <tbody>{itens.map((x) => {
        const codigo = ehAprovacaoCampanha(x) ? x.campanha_codigo : x.codigo
        const nome = ehAprovacaoCampanha(x) ? x.campanha : x.nome
        const prazo = ehAprovacaoCampanha(x) ? x.prazo : x.prazo_pendente
        const st = ehAprovacaoCampanha(x) ? null : STATUS_CAMPANHA[x.status]
        return (
          <tr key={`${codigo}-${ehAprovacaoCampanha(x) ? x.etapa : x.status}`} tabIndex={0} aria-describedby={DICA_LINHA} onClick={() => aoAbrir(codigo)}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); aoAbrir(codigo) } }}
            className={cx('cursor-pointer hover:bg-[#FCFBF9]', prazo && prazoSla(prazo).nivel === 'critico' && 'shadow-[inset_3px_0_0_var(--c-critico)]')}>
            <td className="border-b border-linha py-3.5"><b>{nome}</b><span className="num block text-[12px] text-tinta-3">{codigo}</span></td>
            <td className="border-b border-linha px-3 py-3.5">{ehAprovacaoCampanha(x) ? <Termo dica={explicar('Sua aprovação', 'claims-pend-campanha')}>{tr(`Sua aprovação (${x.etapa_rotulo})`, `Your approval (${x.etapa_rotulo})`)}</Termo> : st ? <StatusBadge tom={st.tom} contexto="claims-pend-campanha">{st.rotulo}</StatusBadge> : x.status_rotulo}{!ehAprovacaoCampanha(x) && x.status === 'em_aprovacao' ? <span className="block text-[12px] text-tinta-3">{tr(`${x.aprovadas} de ${x.etapas} aprovaram`, `${x.aprovadas} of ${x.etapas} approved`)}</span> : null}</td>
            <td className="border-b border-linha py-3.5">{prazo ? <BadgePrazo {...prazoSla(prazo)} /> : <span className="text-tinta-3">{tr('sem prazo', 'no due date')}</span>}</td>
          </tr>
        )
      })}</tbody>
    </table>
  )
}

export default function Pendencias() {
  const perfil = usePerfil()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const pend = usePendenciasPerfil()
  const painel = params.get('painel')
  const campanhaAberta = params.get('campanha')

  const aprov = useMemo(() => [...(pend.aprovacoes.data ?? [])].sort((a, b) => {
    const pa = ehPendencia(a) ? a.prazo : a.etapa_prazo ?? '9999'
    const pb = ehPendencia(b) ? b.prazo : b.etapa_prazo ?? '9999'
    return pa.localeCompare(pb)
  }), [pend.aprovacoes.data])

  function mudar(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (valor) p.set(chave, valor); else p.delete(chave)
    setParams(p)
  }
  function proximo(atual: string) {
    const fila = aprov.map((a) => a.codigo).filter((c) => c !== atual)
    mudar('painel', fila[0] ?? null)
  }
  const erroFila = pend.aprovacoes.error ?? pend.evidencias.error ?? pend.alertas.error ?? pend.campanhas.error
  if (erroFila) return <Erro mensagem={(erroFila as Error).message} />

  const abas = [
    { chave: 'aprovacao' as const, rotulo: perfil.papel === 'vendedor' ? tr('Minhas ações', 'My actions') : tr('Aprovações', 'Approvals'), n: aprov.length },
    ...(pend.temCampanhas ? [{ chave: 'campanha' as const, rotulo: tr('Campanhas', 'Campaigns'), n: pend.campanhas.data?.length ?? 0 }] : []),
    { chave: 'alerta' as const, rotulo: tr('Alertas', 'Alerts'), n: pend.alertas.data?.length ?? 0 },
    { chave: 'evidencia' as const, rotulo: tr('Evidências', 'Evidence'), n: pend.evidencias.data?.length ?? 0 },
  ]
  const pedido = params.get('tipo') as Tipo | null
  const tipo: Tipo = abas.some((a) => a.chave === pedido) ? (pedido as Tipo) : abas[0]?.chave ?? 'alerta'
  return (
    <>
      <CabecalhoPagina titulo={<Termo contexto="claims-pendencias" dica={explicar('Pendências', 'claims-pendencias')}>{tr('Pendências', 'Inbox')}</Termo>}
        pergunta={tr('O que depende de mim e o que vence primeiro?', 'What depends on me, and what is due first?')}
        extra={<p className="mt-1 text-[13px] text-tinta-3">{tr(
          `${pend.total} itens para ${perfil.nome} (${NOME_PAPEL[perfil.papel]}). Ordem: prazo do SLA; atrasados no topo.`,
          `${pend.total} ${pend.total === 1 ? 'item' : 'items'} for ${perfil.nome} (${NOME_PAPEL[perfil.papel]}). Sorted by SLA due date; overdue first.`,
        )}</p>} />
      <p id={DICA_LINHA} className="sr-only">{tr('Enter abre o detalhe', 'Press Enter to open the details')}</p>
      <Cartao rotulo={tr('Fila', 'Queue')}>
        <Abas rotulo={tr('Tipo de pendência', 'Inbox item type')} itens={abas.map((a) => ({ rotulo: a.rotulo, contador: a.n, ativo: tipo === a.chave, aoClicar: () => mudar('tipo', a.chave) }))} />
        <div className="pt-5">
          {pend.carregando ? <Carregando /> : tipo === 'aprovacao' ? <TabelaAprovacoes itens={aprov} aoAbrir={(c) => mudar('painel', c)} papel={perfil.papel} />
            : tipo === 'campanha' ? <TabelaCampanhas itens={pend.campanhas.data ?? []} aoAbrir={(c) => mudar('campanha', c)} />
            : tipo === 'alerta' ? <ListaAlertas alertas={pend.alertas.data ?? []} />
              : <TabelaEvidencias itens={pend.evidencias.data ?? []} aoAbrir={(c) => mudar('painel', c)} />}
        </div>
      </Cartao>
      {perfil.papel === 'vendedor' && <p className="text-[13px] text-tinta-2">{tr('Você acompanha suas ações; cada etapa é decidida por quem aprova conforme o valor da ação.', 'You track your actions; each step is decided by the approver for the action amount.')} <button type="button" className="link-acento" onClick={() => navegar('/verbas/acoes')}>{tr('Ver todas as ações', 'View all actions')}</button></p>}
      {painel && <PainelAcao codigo={painel} aoFechar={() => mudar('painel', null)} proximo={proximo} />}
      {campanhaAberta && <PainelCampanha codigo={campanhaAberta} aoFechar={() => mudar('campanha', null)} />}
    </>
  )
}
