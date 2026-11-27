/**
 * Central de Evidências · detalhe (6.25): "Esta evidência prova a execução? Aceito, peço ajuste ou recuso?".
 * P1: a geotag da foto (distância até a loja e data contra a janela da ação) aparece só para os perfis de controle;
 * para Vendedor e Parceiro não há texto, ícone nem contagem do sinal.
 */
import { useParams } from 'react-router-dom'
import { Check, OctagonAlert, X } from 'lucide-react'
import {
  BadgePrazo, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, ComoCalculamos, EstadoVazio, Erro, LinkAcento, Nota,
  StatusBadge, Timeline, cx,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import {
  NOTA, QUEM_ENVIA, RAIO_GEOTAG_KM, RISCO, SEM_GEOTAG, STATUS_EV, statusVisivel, suspeitaSoGeotag, useDetalheEvidencia,
  useGeotagEvidencia, veGeotagEvidencia, type EvidenciaLinha,
} from '@/dados/evidencias'
import { brl, brlCheio, data, dataCurta, pct } from '@/lib/formato'
import { explicar } from '@/lib/glossario'
import { EN, LOCALE, tr } from '@/lib/idioma'
import { NOME_PAPEL, podeAcessar } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { supabase, exigir } from '@/lib/supabase'
import { useConsulta } from '@/dados/consulta'
import { Migalhas } from '@/shell/Layout'
import { MapaGeotag } from '../auditoria/MapaGeotag'
import { FotoEvidencia, eFoto } from './FotoEvidencia'
import { prazoEvidencia } from './regras'
import { PainelDecisao } from './PainelDecisao'

function Confere({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  if (ok === null) return <span className="text-tinta-2">{children}</span>
  return (
    <span className={cx('inline-flex items-start gap-1.5', ok ? 'text-tinta' : 'text-critico')}>
      {ok ? <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-ok" /> : <X aria-hidden className="mt-0.5 h-4 w-4 flex-none" />}
      <span>{children}</span>
    </span>
  )
}

function km(v: number): string {
  return `${v.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** Metadados da evidência. Data e local da foto (geotag) só para os perfis de controle. */
function Metadados({ e, controle }: { e: EvidenciaLinha; controle: boolean }) {
  const foto = eFoto(e.item, e.enviado_por)
  const dataOk = e.data_foto ? e.data_foto >= e.inicio && e.data_foto <= e.fim : null
  const dist = e.distancia_km === null ? null : Number(e.distancia_km)
  const localOk = dist !== null ? dist <= RAIO_GEOTAG_KM : null
  const linhas: [string, React.ReactNode][] = [
    [tr('Enviada em', 'Submitted on'), tr(`${data(e.enviada_em)} por ${QUEM_ENVIA[e.enviado_por].toLowerCase()}`, `${data(e.enviada_em)} by ${QUEM_ENVIA[e.enviado_por].toLowerCase()}`)],
    [tr('Período da ação', 'Action period'), tr(`${data(e.inicio)} a ${data(e.fim)}`, `${data(e.inicio)} to ${data(e.fim)}`)],
  ]
  if (foto && controle) {
    linhas.push([tr('Data da foto', 'Photo date'), <Confere key="d" ok={dataOk}>{e.data_foto
      ? tr(`${data(e.data_foto)}, ${dataOk ? 'dentro' : 'fora'} da janela da ação`, `${data(e.data_foto)}, ${dataOk ? 'inside' : 'outside'} the action window`)
      : tr('Sem data na foto', 'No date on the photo')}</Confere>])
    linhas.push([tr('Geotag', 'Geotag'), <Confere key="l" ok={localOk}>{dist !== null
      ? tr(`${e.cidade_foto ?? 'local da foto'}, a ${km(dist)} da loja em ${e.cidade_loja} (aceito até ${RAIO_GEOTAG_KM} km)`,
        `${e.cidade_foto ?? 'photo location'}, ${km(dist)} from the store in ${e.cidade_loja} (accepted up to ${RAIO_GEOTAG_KM} km)`)
      : SEM_GEOTAG}</Confere>])
  } else if (!foto) {
    linhas.push([tr('Tipo de arquivo', 'File type'), tr('Documento', 'Document')])
  }
  return (
    <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2.5 text-[14px]">
      {linhas.map(([r, v]) => <div key={r} className="contents"><dt className="text-tinta-2"><Termo contexto="claims-evidencia">{r}</Termo></dt><dd>{v}</dd></div>)}
    </dl>
  )
}

/** Sinal de geotag (só controle): esquema da loja e da foto quando a distância ou a data não conferem. */
function SinalGeotag({ id }: { id: number }) {
  const q = useGeotagEvidencia(id, true)
  const g = q.data
  if (!g || !g.sinal) return null
  return (
    <Cartao rotulo={tr('Sinal de geotag', 'Geotag signal')}>
      <CabecalhoCartao titulo={tr(`Sinal de auditoria: ${g.motivo ?? 'geotag não confere'}`, `Audit signal: ${g.motivo ?? 'geotag does not match'}`)} dica={explicar('Sinal de auditoria', 'claims-evidencia')}
        sub={tr('Visível só para Controller, Diretoria, Gerente Sênior e Finanças; o cliente e o vendedor não veem este sinal',
          'Visible only to Controller, Leadership, Senior Manager and Finance; the customer and the sales rep do not see this signal')} />
      <MapaGeotag g={g} />
    </Cartao>
  )
}

function NotaComponentes({ e, controle }: { e: EvidenciaLinha; controle: boolean }) {
  const c = e.nota_componentes
  if (!c || e.nota_conformidade === null) return <p className="text-[14px] text-tinta-2">{tr('Este item ainda não tem nota.', 'This item has no score yet.')}</p>
  const faixa = e.risco ? RISCO[e.risco] : null
  // a checagem de local da foto só aparece para os perfis de controle; para os demais vira "Outras conferências"
  const local: [string, number, number] = controle && c.local !== undefined
    ? [tr('Local confere com a loja', 'Location matches the store'), c.local, NOTA.pesos.local]
    : [tr('Outras conferências', 'Other checks'), c.outras ?? c.local ?? 0, NOTA.pesos.local]
  const partes: [string, number, number][] = [
    [tr('Imagem inédita', 'New image'), c.imagem, NOTA.pesos.imagem], local,
    [tr('Data dentro do período', 'Date within the period'), c.data, NOTA.pesos.data], [tr('Itens do checklist visíveis', 'Checklist items visible'), c.checklist, NOTA.pesos.checklist],
  ]
  const itens = c.itens_checklist
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <Dica texto={explicar('Nota de conformidade', 'claims-evidencia')}><span className="num text-[36px] font-semibold leading-none">{e.nota_conformidade}<small className="text-[16px] font-medium text-tinta-2">/100</small></span></Dica>
        {faixa && <StatusBadge tom={faixa.tom} contexto="claims-evidencia-risco">{faixa.rotulo}</StatusBadge>}
      </div>
      <ul className="flex flex-col gap-2.5">
        {partes.map(([r, v, max]) => (
          <li key={r} className="text-[14px]">
            <div className="flex justify-between gap-3"><Termo contexto="claims-evidencia">{r}</Termo><b className="num">{v} {tr('de', 'of')} {max}</b></div>
            <div className="mt-1 h-1.5 rounded-full bg-superficie-2"><div className={cx('h-full rounded-full', v === 0 ? 'bg-critico' : v < max ? 'bg-atencao' : 'bg-tinta')} style={{ width: `${Math.max(v === 0 ? 3 : 0, (v / max) * 100)}%` }} /></div>
          </li>
        ))}
      </ul>
      {itens && eFoto(e.item, e.enviado_por) && (
        <div>
          <h3 className="mb-2 text-[14px]"><Termo contexto="claims-evidencia">{tr('Checklist do tipo', 'Checklist for this type')}</Termo></h3>
          <ul className="flex flex-col gap-1.5 text-[14px]">
            {([['produto', tr('Produto exposto', 'Product on display')], ['material', tr('Material de ponto de venda', 'Point-of-sale material')], ['loja', tr('Loja identificável', 'Identifiable store')]] as const).map(([k, r]) => {
              const v = itens[k] ?? 0
              return <li key={k}><Confere ok={v > 0}><Termo contexto="claims-evidencia">{r}</Termo> <span className="num text-tinta-2">({v} {tr('de', 'of')} {NOTA.checklist[k]})</span></Confere></li>
            })}
          </ul>
        </div>
      )}
      <ComoCalculamos>
        <p>{partes.map(([, v]) => v).join(' + ')} = {e.nota_conformidade}</p>
        {EN
          ? <p>Bands: {NOTA.conforme} or more compliant; {NOTA.revisao} to {NOTA.conforme - 1} review; below {NOTA.revisao} at risk.</p>
          : <p>Faixas: {NOTA.conforme} ou mais conforme; {NOTA.revisao} a {NOTA.conforme - 1} revisar; abaixo de {NOTA.revisao} risco.</p>}
      </ComoCalculamos>
    </div>
  )
}

function Gemea({ e, g, controle }: { e: EvidenciaLinha; g: EvidenciaLinha | null; controle: boolean }) {
  const lado = (x: EvidenciaLinha, titulo: string) => (
    <div className="flex flex-col gap-3">
      <h3 className="text-[14px] text-tinta-2">{titulo}</h3>
      <FotoEvidencia id={x.id} item={x.item} enviadoPor={x.enviado_por} caminho={x.arquivo_path} hash={x.hash_imagem} rotulo={tr(`Foto da ${x.acao_codigo}`, `Photo for ${x.acao_codigo}`)} semLegenda />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Cliente', 'Customer')}</Termo></dt><dd><b>{x.cliente}</b></dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Ação', 'Action')}</Termo></dt><dd className="num">{x.acao_codigo} · {brl(x.valor)}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Loja em', 'Store in')}</Termo></dt><dd>{x.cidade_loja}{controle && x.cidade_foto ? tr(`; foto em ${x.cidade_foto}`, `; photo in ${x.cidade_foto}`) : ''}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Vendedor', 'Sales rep')}</Termo></dt><dd>{x.vendedor}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Assinatura', 'Signature')}</Termo></dt><dd className="num">{x.hash_imagem ? x.hash_imagem.slice(0, 8) : tr('n/d', 'n/a')}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Nota', 'Score')}</Termo></dt><dd className="num">{x.nota_conformidade ?? tr('n/d', 'n/a')}/100</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">{tr('Situação', 'Status')}</Termo></dt><dd><StatusBadge tom={STATUS_EV[x.status]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[x.status]?.rotulo ?? x.status}</StatusBadge></dd>
      </dl>
    </div>
  )
  return (
    <Cartao rotulo={tr('Comparação com a outra ação', 'Comparison with the other action')}>
      <CabecalhoCartao titulo={tr('A mesma imagem aparece em outra ação', 'The same image appears in another action')} contexto="claims-evidencia" sub={g
        ? tr(`Mesma assinatura de arquivo em ${g.acao_codigo} (${g.cliente})${g.vendedor !== e.vendedor ? '; vendedores diferentes nas duas ações' : ''}`,
          `Same file signature in ${g.acao_codigo} (${g.cliente})${g.vendedor !== e.vendedor ? '; different sales reps on the two actions' : ''}`)
        : tr('A outra ação está fora da sua carteira.', 'The other action is outside your portfolio.')} />
      <div className="grid gap-6 md:grid-cols-2">
        {lado(e, tr('Esta evidência', 'This evidence'))}
        {g ? lado(g, tr('Outra ação', 'Other action')) : <EstadoVazio titulo={tr('Ação fora da sua carteira', 'Action outside your portfolio')} />}
      </div>
    </Cartao>
  )
}

/** Link para o caso de auditoria ligado à ação (cena 6), só para quem acessa a Auditoria. */
function LinkCaso({ acaoId }: { acaoId: number }) {
  const ve = podeAcessar(usePerfil().papel, '/auditoria/anomalias')
  const q = useConsulta(['evidencia-caso', acaoId], async () => exigir<{ codigo: string }[]>(await supabase.from('anomalia').select('codigo').eq('acao_id', acaoId).order('id').limit(1)), ve)
  const codigo = q.data?.[0]?.codigo
  return codigo ? <LinkAcento para={`/auditoria/anomalias/${codigo}`}>{tr('Abrir caso', 'Open case')} {codigo}</LinkAcento> : null
}

export default function EvidenciaDetalhe() {
  const perfil = usePerfil()
  const { id } = useParams()
  const num = /^\d+$/.test(id ?? '') ? Number(id) : null
  const q = useDetalheEvidencia(num)
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (num !== null && q.isLoading) return <Carregando />
  if (num === null || !q.data) {
    return (
      <>
        <Migalhas itens={[{ rotulo: tr('Evidências', 'Evidence'), para: '/evidencias' }, { rotulo: tr('Não encontrada', 'Not found') }]} />
        <CabecalhoPagina titulo={tr('Evidência não encontrada', 'Evidence not found')} />
        <EstadoVazio titulo={tr('Nada para mostrar aqui', 'Nothing to show here')} texto={tr('Ela não existe ou está fora da sua carteira.', 'It does not exist or is outside your portfolio.')}
          acao={<LinkAcento para="/evidencias">{tr('Voltar à fila', 'Back to the queue')}</LinkAcento>} />
      </>
    )
  }
  const { ev: e, gemea, irmas, etapas } = q.data
  const controle = veGeotagEvidencia(perfil.papel)
  const status = statusVisivel(e, controle)
  const st = STATUS_EV[status]
  const soGeotag = suspeitaSoGeotag(e)
  const aberta = ['enviada', 'suspeita', 'ajuste'].includes(status)
  const tempo = [
    ...etapas.filter((x) => x.decidido_em).map((x) => ({ quando: x.decidido_em as string, texto: EN
      ? <>Action {x.status === 'aprovado' ? 'approved' : x.status} by {NOME_PAPEL[x.papel] ?? x.papel}</>
      : <>Ação {x.status === 'aprovado' ? 'aprovada' : x.status} por {NOME_PAPEL[x.papel] ?? x.papel}</> })),
    ...(e.enviada_em ? [{ quando: e.enviada_em, texto: <>{tr('Evidência enviada por', 'Evidence submitted by')} {QUEM_ENVIA[e.enviado_por].toLowerCase()}</> }] : []),
    ...(status === 'suspeita' ? [{ quando: e.enviada_em ?? '', texto: EN
      ? <>Flagged as suspected: {soGeotag ? 'photo taken far from the store' : 'duplicate image'}; {brl(e.valor_retido)} on hold</>
      : <>Marcada como suspeita: {soGeotag ? 'foto longe da loja' : 'imagem repetida'}; {brl(e.valor_retido)} retidos</> }] : []),
    ...(e.decidida_em ? [{ quando: e.decidida_em, texto: <>{st?.rotulo ?? e.status} {tr('por', 'by')} {NOME_PAPEL[e.decidida_por ?? ''] ?? e.decidida_por}{e.motivo ? `: ${e.motivo}` : ''}</> }] : []),
  ].sort((a, b) => a.quando.localeCompare(b.quando)).map((x) => ({ ...x, quando: data(x.quando) }))

  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Evidências', 'Evidence'), para: '/evidencias' }, { rotulo: `${e.acao_codigo} · ${e.item}` }]} />
      <CabecalhoPagina titulo={e.item} pergunta={tr('Esta evidência prova a execução? Aceito, peço ajuste ou recuso?', 'Does this prove execution? Accept, request changes or reject?')}
        extra={(
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-tinta-2">
            <StatusBadge tom={st?.tom ?? 'neutro'} contexto="claims-evidencia-status">{st?.rotulo ?? status}</StatusBadge>
            <span><b className="text-tinta">{e.cliente}</b> · {e.cidade_loja}/{e.uf}</span>
            <span className="num">{e.acao_codigo} · {e.tipo_nome} · {brlCheio(e.valor)}</span>
            {aberta && <BadgePrazo {...prazoEvidencia(e)} />}
          </div>
        )}
        acoes={<span className="flex flex-wrap items-center gap-4"><LinkCaso acaoId={e.acao_id} /><LinkAcento para={`/verbas/acoes/${e.acao_codigo}`}>{tr('Abrir a ação', 'Open the action')}</LinkAcento></span>} />

      {status === 'suspeita' && (
        <div role="alert" className="flex items-start gap-3 rounded-md bg-critico-bg p-4 text-[14px] text-critico">
          <OctagonAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          <div className="text-tinta">{soGeotag
            ? (EN
              ? <><Termo dica={explicar('Suspeita: foto longe da loja', 'claims-evidencia')}><b className="text-critico">Suspected: photo taken far from the store.</b></Termo> {e.cidade_foto ? `The photo was taken in ${e.cidade_foto}` : 'The photo was taken'}{e.distancia_km !== null ? `, ${km(Number(e.distancia_km))} from the store` : ''}. </>
              : <><Termo dica={explicar('Suspeita: foto longe da loja', 'claims-evidencia')}><b className="text-critico">Suspeita: foto longe da loja.</b></Termo> {e.cidade_foto ? `A foto foi tirada em ${e.cidade_foto}` : 'A foto foi tirada'}{e.distancia_km !== null ? `, a ${km(Number(e.distancia_km))} da loja` : ''}. </>)
            : (EN
              ? <><Termo dica={explicar('Suspeita de duplicidade', 'claims-evidencia')}><b className="text-critico">Suspected duplicate.</b></Termo> {gemea ? <>The same image was used in {gemea.acao_codigo} ({gemea.cliente}), {STATUS_EV[gemea.status]?.rotulo.toLowerCase()}. </> : null}</>
              : <><Termo dica={explicar('Suspeita de duplicidade', 'claims-evidencia')}><b className="text-critico">Suspeita de duplicidade.</b></Termo> {gemea ? <>A mesma imagem foi usada na {gemea.acao_codigo} ({gemea.cliente}), {STATUS_EV[gemea.status]?.rotulo.toLowerCase()}. </> : null}</>)}
            {EN
              ? <>{brl(e.valor_retido)} on hold{Number(e.valor) > 0 ? ` (${pct(Number(e.valor_retido) / Number(e.valor))} of the action amount)` : ''} until the Controller decides.</>
              : <>{brl(e.valor_retido)} retidos{Number(e.valor) > 0 ? ` (${pct(Number(e.valor_retido) / Number(e.valor))} do valor da ação)` : ''} até a decisão do Controller.</>}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Cartao rotulo={tr('Arquivo e metadados', 'File and metadata')}>
          <CabecalhoCartao titulo={eFoto(e.item, e.enviado_por) ? tr('Foto enviada', 'Uploaded photo') : tr('Documento enviado', 'Uploaded document')} contexto="claims-evidencia"
            sub={tr(`Envio de ${dataCurta(e.enviada_em)}`, `Submitted ${dataCurta(e.enviada_em)}`)} />
          <div className="flex flex-col gap-5">
            <FotoEvidencia id={e.id} item={e.item} enviadoPor={e.enviado_por} caminho={e.arquivo_path} hash={e.hash_imagem} rotulo={`${e.item} · ${e.acao_codigo}`} zoom />
            <Metadados e={e} controle={controle} />
          </div>
        </Cartao>
        <div className="flex flex-col gap-6">
          <Cartao rotulo={tr('Nota de conformidade', 'Compliance score')}>
            <CabecalhoCartao titulo={tr('Nota de conformidade', 'Compliance score')} contexto="claims-evidencia" sub={tr('Quanto a evidência confere com o combinado', 'How well the proof of execution matches what was agreed')} />
            <NotaComponentes e={e} controle={controle} />
          </Cartao>
          <PainelDecisao key={e.id} e={e} />
        </div>
      </div>

      {controle && eFoto(e.item, e.enviado_por) && <SinalGeotag id={e.id} />}

      {e.gemea_id !== null && <Gemea e={e} g={gemea} controle={controle} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao rotulo={tr('Linha do tempo', 'Timeline')}>
          <CabecalhoCartao titulo={tr('Linha do tempo', 'Timeline')} contexto="claims-evidencia" />
          {tempo.length ? <Timeline itens={tempo} /> : <p className="text-[14px] text-tinta-2">{tr('Sem eventos.', 'No events.')}</p>}
        </Cartao>
        <Cartao rotulo={tr('Outros itens da ação', 'Other items in the action')}>
          <CabecalhoCartao titulo={tr('Outros itens desta ação', 'Other items in this action')} contexto="claims-evidencia" sub={e.objetivo} />
          {irmas.length === 0 ? <p className="text-[14px] text-tinta-2">{tr('A ação tem só este item.', 'This action has only this item.')}</p> : (
            <ul className="flex flex-col divide-y divide-linha text-[14px]">
              {irmas.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{x.item}<span className="block text-[12px] text-tinta-3">{QUEM_ENVIA[x.enviado_por]}</span></span>
                  <StatusBadge tom={STATUS_EV[statusVisivel(x, controle)]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[statusVisivel(x, controle)]?.rotulo ?? x.status}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4"><Nota>{tr('Vendedor da conta', 'Account sales rep')}: {e.vendedor}.</Nota></div>
        </Cartao>
      </div>
    </>
  )
}
