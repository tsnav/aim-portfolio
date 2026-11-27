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
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** Metadados da evidência. Data e local da foto (geotag) só para os perfis de controle. */
function Metadados({ e, controle }: { e: EvidenciaLinha; controle: boolean }) {
  const foto = eFoto(e.item, e.enviado_por)
  const dataOk = e.data_foto ? e.data_foto >= e.inicio && e.data_foto <= e.fim : null
  const dist = e.distancia_km === null ? null : Number(e.distancia_km)
  const localOk = dist !== null ? dist <= RAIO_GEOTAG_KM : null
  const linhas: [string, React.ReactNode][] = [
    ['Enviada em', `${data(e.enviada_em)} por ${QUEM_ENVIA[e.enviado_por].toLowerCase()}`],
    ['Período da ação', `${data(e.inicio)} a ${data(e.fim)}`],
  ]
  if (foto && controle) {
    linhas.push(['Data da foto', <Confere key="d" ok={dataOk}>{e.data_foto ? `${data(e.data_foto)}, ${dataOk ? 'dentro' : 'fora'} da janela da ação` : 'Sem data na foto'}</Confere>])
    linhas.push(['Geotag', <Confere key="l" ok={localOk}>{dist !== null
      ? `${e.cidade_foto ?? 'local da foto'}, a ${km(dist)} da loja em ${e.cidade_loja} (aceito até ${RAIO_GEOTAG_KM} km)`
      : SEM_GEOTAG}</Confere>])
  } else if (!foto) {
    linhas.push(['Tipo de arquivo', 'Documento'])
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
    <Cartao rotulo="Sinal de geotag">
      <CabecalhoCartao titulo={`Sinal de auditoria: ${g.motivo ?? 'geotag não confere'}`} dica={explicar('Sinal de auditoria', 'claims-evidencia')}
        sub="Visível só para Controller, Diretoria, Gerente Sênior e Finanças; o cliente e o vendedor não veem este sinal" />
      <MapaGeotag g={g} />
    </Cartao>
  )
}

function NotaComponentes({ e, controle }: { e: EvidenciaLinha; controle: boolean }) {
  const c = e.nota_componentes
  if (!c || e.nota_conformidade === null) return <p className="text-[14px] text-tinta-2">Este item ainda não tem nota.</p>
  const faixa = e.risco ? RISCO[e.risco] : null
  // a checagem de local da foto só aparece para os perfis de controle; para os demais vira "Outras conferências"
  const local: [string, number, number] = controle && c.local !== undefined
    ? ['Local confere com a loja', c.local, NOTA.pesos.local]
    : ['Outras conferências', c.outras ?? c.local ?? 0, NOTA.pesos.local]
  const partes: [string, number, number][] = [
    ['Imagem inédita', c.imagem, NOTA.pesos.imagem], local,
    ['Data dentro do período', c.data, NOTA.pesos.data], ['Itens do checklist visíveis', c.checklist, NOTA.pesos.checklist],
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
            <div className="flex justify-between gap-3"><Termo contexto="claims-evidencia">{r}</Termo><b className="num">{v} de {max}</b></div>
            <div className="mt-1 h-1.5 rounded-full bg-superficie-2"><div className={cx('h-full rounded-full', v === 0 ? 'bg-critico' : v < max ? 'bg-atencao' : 'bg-tinta')} style={{ width: `${Math.max(v === 0 ? 3 : 0, (v / max) * 100)}%` }} /></div>
          </li>
        ))}
      </ul>
      {itens && eFoto(e.item, e.enviado_por) && (
        <div>
          <h3 className="mb-2 text-[14px]"><Termo contexto="claims-evidencia">Checklist do tipo</Termo></h3>
          <ul className="flex flex-col gap-1.5 text-[14px]">
            {([['produto', 'Produto exposto'], ['material', 'Material de ponto de venda'], ['loja', 'Loja identificável']] as const).map(([k, r]) => {
              const v = itens[k] ?? 0
              return <li key={k}><Confere ok={v > 0}><Termo contexto="claims-evidencia">{r}</Termo> <span className="num text-tinta-2">({v} de {NOTA.checklist[k]})</span></Confere></li>
            })}
          </ul>
        </div>
      )}
      <ComoCalculamos>
        <p>{partes.map(([, v]) => v).join(' + ')} = {e.nota_conformidade}</p>
        <p>Faixas: {NOTA.conforme} ou mais conforme; {NOTA.revisao} a {NOTA.conforme - 1} revisar; abaixo de {NOTA.revisao} risco.</p>
      </ComoCalculamos>
    </div>
  )
}

function Gemea({ e, g, controle }: { e: EvidenciaLinha; g: EvidenciaLinha | null; controle: boolean }) {
  const lado = (x: EvidenciaLinha, titulo: string) => (
    <div className="flex flex-col gap-3">
      <h3 className="text-[14px] text-tinta-2">{titulo}</h3>
      <FotoEvidencia id={x.id} item={x.item} enviadoPor={x.enviado_por} caminho={x.arquivo_path} hash={x.hash_imagem} rotulo={`Foto da ${x.acao_codigo}`} semLegenda />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Cliente</Termo></dt><dd><b>{x.cliente}</b></dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Ação</Termo></dt><dd className="num">{x.acao_codigo} · {brl(x.valor)}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Loja em</Termo></dt><dd>{x.cidade_loja}{controle && x.cidade_foto ? `; foto em ${x.cidade_foto}` : ''}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Vendedor</Termo></dt><dd>{x.vendedor}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Assinatura</Termo></dt><dd className="num">{x.hash_imagem ? x.hash_imagem.slice(0, 8) : 'n/d'}</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Nota</Termo></dt><dd className="num">{x.nota_conformidade ?? 'n/d'}/100</dd>
        <dt className="text-tinta-2"><Termo contexto="claims-evidencia-gemea">Situação</Termo></dt><dd><StatusBadge tom={STATUS_EV[x.status]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[x.status]?.rotulo ?? x.status}</StatusBadge></dd>
      </dl>
    </div>
  )
  return (
    <Cartao rotulo="Comparação com a outra ação">
      <CabecalhoCartao titulo="A mesma imagem aparece em outra ação" contexto="claims-evidencia" sub={g ? `Mesma assinatura de arquivo em ${g.acao_codigo} (${g.cliente})${g.vendedor !== e.vendedor ? '; vendedores diferentes nas duas ações' : ''}` : 'A outra ação está fora da sua carteira.'} />
      <div className="grid gap-6 md:grid-cols-2">
        {lado(e, 'Esta evidência')}
        {g ? lado(g, 'Outra ação') : <EstadoVazio titulo="Ação fora da sua carteira" />}
      </div>
    </Cartao>
  )
}

/** Link para o caso de auditoria ligado à ação (cena 6), só para quem acessa a Auditoria. */
function LinkCaso({ acaoId }: { acaoId: number }) {
  const ve = podeAcessar(usePerfil().papel, '/auditoria/anomalias')
  const q = useConsulta(['evidencia-caso', acaoId], async () => exigir<{ codigo: string }[]>(await supabase.from('anomalia').select('codigo').eq('acao_id', acaoId).order('id').limit(1)), ve)
  const codigo = q.data?.[0]?.codigo
  return codigo ? <LinkAcento para={`/auditoria/anomalias/${codigo}`}>Abrir caso {codigo}</LinkAcento> : null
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
        <Migalhas itens={[{ rotulo: 'Evidências', para: '/evidencias' }, { rotulo: 'Não encontrada' }]} />
        <CabecalhoPagina titulo="Evidência não encontrada" />
        <EstadoVazio titulo="Nada para mostrar aqui" texto="Ela não existe ou está fora da sua carteira." acao={<LinkAcento para="/evidencias">Voltar à fila</LinkAcento>} />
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
    ...etapas.filter((x) => x.decidido_em).map((x) => ({ quando: x.decidido_em as string, texto: <>Ação {x.status === 'aprovado' ? 'aprovada' : x.status} por {NOME_PAPEL[x.papel] ?? x.papel}</> })),
    ...(e.enviada_em ? [{ quando: e.enviada_em, texto: <>Evidência enviada por {QUEM_ENVIA[e.enviado_por].toLowerCase()}</> }] : []),
    ...(status === 'suspeita' ? [{ quando: e.enviada_em ?? '', texto: <>Marcada como suspeita: {soGeotag ? 'foto longe da loja' : 'imagem repetida'}; {brl(e.valor_retido)} retidos</> }] : []),
    ...(e.decidida_em ? [{ quando: e.decidida_em, texto: <>{st?.rotulo ?? e.status} por {NOME_PAPEL[e.decidida_por ?? ''] ?? e.decidida_por}{e.motivo ? `: ${e.motivo}` : ''}</> }] : []),
  ].sort((a, b) => a.quando.localeCompare(b.quando)).map((x) => ({ ...x, quando: data(x.quando) }))

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Evidências', para: '/evidencias' }, { rotulo: `${e.acao_codigo} · ${e.item}` }]} />
      <CabecalhoPagina titulo={e.item} pergunta="Esta evidência prova a execução? Aceito, peço ajuste ou recuso?"
        extra={(
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-tinta-2">
            <StatusBadge tom={st?.tom ?? 'neutro'} contexto="claims-evidencia-status">{st?.rotulo ?? status}</StatusBadge>
            <span><b className="text-tinta">{e.cliente}</b> · {e.cidade_loja}/{e.uf}</span>
            <span className="num">{e.acao_codigo} · {e.tipo_nome} · {brlCheio(e.valor)}</span>
            {aberta && <BadgePrazo {...prazoEvidencia(e)} />}
          </div>
        )}
        acoes={<span className="flex flex-wrap items-center gap-4"><LinkCaso acaoId={e.acao_id} /><LinkAcento para={`/verbas/acoes/${e.acao_codigo}`}>Abrir a ação</LinkAcento></span>} />

      {status === 'suspeita' && (
        <div role="alert" className="flex items-start gap-3 rounded-md bg-critico-bg p-4 text-[14px] text-critico">
          <OctagonAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          <div className="text-tinta">{soGeotag
            ? <><Termo dica={explicar('Suspeita: foto longe da loja', 'claims-evidencia')}><b className="text-critico">Suspeita: foto longe da loja.</b></Termo> {e.cidade_foto ? `A foto foi tirada em ${e.cidade_foto}` : 'A foto foi tirada'}{e.distancia_km !== null ? `, a ${km(Number(e.distancia_km))} da loja` : ''}. </>
            : <><Termo dica={explicar('Suspeita de duplicidade', 'claims-evidencia')}><b className="text-critico">Suspeita de duplicidade.</b></Termo> {gemea ? <>A mesma imagem foi usada na {gemea.acao_codigo} ({gemea.cliente}), {STATUS_EV[gemea.status]?.rotulo.toLowerCase()}. </> : null}</>}
            {brl(e.valor_retido)} retidos{Number(e.valor) > 0 ? ` (${pct(Number(e.valor_retido) / Number(e.valor))} do valor da ação)` : ''} até a decisão do Controller.</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Cartao rotulo="Arquivo e metadados">
          <CabecalhoCartao titulo={eFoto(e.item, e.enviado_por) ? 'Foto enviada' : 'Documento enviado'} contexto="claims-evidencia" sub={`Envio de ${dataCurta(e.enviada_em)}`} />
          <div className="flex flex-col gap-5">
            <FotoEvidencia id={e.id} item={e.item} enviadoPor={e.enviado_por} caminho={e.arquivo_path} hash={e.hash_imagem} rotulo={`${e.item} · ${e.acao_codigo}`} zoom />
            <Metadados e={e} controle={controle} />
          </div>
        </Cartao>
        <div className="flex flex-col gap-6">
          <Cartao rotulo="Nota de conformidade">
            <CabecalhoCartao titulo="Nota de conformidade" contexto="claims-evidencia" sub="Quanto a evidência confere com o combinado" />
            <NotaComponentes e={e} controle={controle} />
          </Cartao>
          <PainelDecisao key={e.id} e={e} />
        </div>
      </div>

      {controle && eFoto(e.item, e.enviado_por) && <SinalGeotag id={e.id} />}

      {e.gemea_id !== null && <Gemea e={e} g={gemea} controle={controle} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao rotulo="Linha do tempo">
          <CabecalhoCartao titulo="Linha do tempo" contexto="claims-evidencia" />
          {tempo.length ? <Timeline itens={tempo} /> : <p className="text-[14px] text-tinta-2">Sem eventos.</p>}
        </Cartao>
        <Cartao rotulo="Outros itens da ação">
          <CabecalhoCartao titulo="Outros itens desta ação" contexto="claims-evidencia" sub={e.objetivo} />
          {irmas.length === 0 ? <p className="text-[14px] text-tinta-2">A ação tem só este item.</p> : (
            <ul className="flex flex-col divide-y divide-linha text-[14px]">
              {irmas.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{x.item}<span className="block text-[12px] text-tinta-3">{QUEM_ENVIA[x.enviado_por]}</span></span>
                  <StatusBadge tom={STATUS_EV[statusVisivel(x, controle)]?.tom ?? 'neutro'} contexto="claims-evidencia-status">{STATUS_EV[statusVisivel(x, controle)]?.rotulo ?? x.status}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4"><Nota>Vendedor da conta: {e.vendedor}.</Nota></div>
        </Cartao>
      </div>
    </>
  )
}
