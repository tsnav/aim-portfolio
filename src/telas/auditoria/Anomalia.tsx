/** Auditoria · caso de anomalia: "Confirmo, descarto ou recupero, e com qual prova?". */
import { useParams } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight } from 'lucide-react'
import {
  BadgePrazo, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, Nota, Timeline,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { tr } from '@/lib/idioma'
import { ROTULO_TIPO, codigoDoParametro, useAnomalia, useEventosAnomalia, type AnomaliaLinha } from '@/dados/auditoria'
import { brlCheio, data } from '@/lib/formato'
import { prazoSla } from '@/lib/datas'
import { podeAcessar } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Migalhas } from '@/shell/Layout'
import { ChipsSinais, SeloScore, SeloSituacao, dataHora, nomePerfil } from './comum'
import { EvidenciasCaso } from './EvidenciasCaso'
import { PainelCaso } from './PainelCaso'

interface ItemLigado { tipo: string; rotulo: string; para: string }

function itensLigados(a: AnomaliaLinha): ItemLigado[] {
  const itens: ItemLigado[] = [{ tipo: tr('Cliente', 'Customer'), rotulo: `${a.cliente} · ${a.cidade}/${a.uf}`, para: `/clientes/${a.cliente_codigo}` }]
  if (a.acao_codigo) itens.push({ tipo: tr('Ação', 'Action'), rotulo: `${a.acao_codigo} · ${a.tipo_verba ?? ''}`, para: `/verbas/acoes/${a.acao_codigo}` })
  if (a.tipo === 'prebate_sem_devolucao' && a.acao_codigo) itens.push({ tipo: 'Prebate', rotulo: a.acao_codigo, para: `/verbas/prebates?painel=${a.acao_codigo}` })
  if (a.claim_codigo) itens.push({ tipo: 'Claim', rotulo: a.claim_codigo, para: `/verbas/claims?painel=${a.claim_codigo}` })
  if (a.maquina_codigo) itens.push({ tipo: tr('Máquina', 'Machine'), rotulo: a.maquina_codigo, para: `/maquinas/${a.maquina_codigo}` })
  if (a.acao_id || a.claim_id) itens.push({
    tipo: tr('Saída para NC', 'Credit note status'),
    rotulo: a.id_operacoes
      ? `Agreement ${a.id_operacoes}${a.em_extracao ? tr(' · em extração, aguardando NC', ' · in extraction, waiting for credit note') : ''}`
      : tr('Extração e notas de crédito', 'Extraction and credit notes'),
    para: '/verbas/saida-nc',
  })
  return itens
}

function Ligados({ a }: { a: AnomaliaLinha }) {
  const perfil = usePerfil()
  return (
    <Cartao rotulo={tr('Itens ligados', 'Linked items')}>
      <CabecalhoCartao titulo={tr('Itens ligados', 'Linked items')} contexto="auditoria" sub={tr(`Vendedor da conta: ${a.vendedor ?? 'n/d'}`, `Account sales rep: ${a.vendedor ?? 'n/a'}`)} />
      <ul className="flex flex-col divide-y divide-linha text-[14px]">
        {itensLigados(a).map((it) => (
          <li key={`${it.tipo}-${it.para}`} className="flex items-center justify-between gap-3 py-2.5">
            <span><span className="block text-[12px] text-tinta-3"><Termo contexto="auditoria-ligado">{it.tipo}</Termo></span>{it.rotulo}</span>
            {podeAcessar(perfil.papel, it.para.split('?')[0])
              ? <LinkAcento para={it.para}>{tr('Abrir', 'Open')}<ArrowUpRight aria-hidden className="ml-0.5 inline h-3.5 w-3.5" /></LinkAcento>
              : <span className="text-[12px] text-tinta-3"><Termo contexto="auditoria">{tr('fora do seu acesso', 'outside your access')}</Termo></span>}
          </li>
        ))}
      </ul>
    </Cartao>
  )
}

function LinhaDoTempo({ codigo }: { codigo: string }) {
  const q = useEventosAnomalia(codigo)
  let corpo
  if (q.error) corpo = <Erro mensagem={(q.error as Error).message} />
  else if (!q.data) corpo = <Carregando />
  else if (q.data.length === 0) corpo = <p className="text-[14px] text-tinta-2">{tr('Sem eventos visíveis nas tabelas de origem.', 'No visible events in the source tables.')}</p>
  else {
    corpo = <Timeline itens={q.data.map((e) => {
      const por = tr('por', 'by')
      const quem = e.ator ? ` ${por} ${e.ator}${e.papel ? ` (${nomePerfil(e.papel)})` : ''}` : e.papel ? ` ${por} ${nomePerfil(e.papel)}` : ''
      return { quando: dataHora(e.quando), texto: <>{e.texto}{quem}</> }
    })} />
  }
  return (
    <Cartao rotulo={tr('Linha do tempo', 'Timeline')}>
      <CabecalhoCartao titulo={tr('Linha do tempo', 'Timeline')} contexto="auditoria" sub={tr('Montada das tabelas de origem e da trilha de auditoria', 'Built from the source tables and the audit trail')} />
      {corpo}
    </Cartao>
  )
}

export default function Anomalia() {
  const { id } = useParams()
  const codigo = codigoDoParametro(id)
  const q = useAnomalia(codigo)
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (codigo && q.isLoading) return <Carregando />
  if (!codigo || !q.data) {
    return (
      <>
        <Migalhas itens={[{ rotulo: tr('Auditoria', 'Audit'), para: '/auditoria/riscos' }, { rotulo: tr('Caso não encontrado', 'Case not found') }]} />
        <CabecalhoPagina titulo={tr('Caso não encontrado', 'Case not found')} />
        <EstadoVazio titulo={tr('Nada para mostrar aqui', 'Nothing to show here')} texto={tr('O caso não existe ou está fora da sua região.', 'The case does not exist or is outside your region.')}
          acao={<LinkAcento para="/auditoria/riscos">{tr('Voltar aos riscos', 'Back to risks')}</LinkAcento>} />
      </>
    )
  }
  const a = q.data
  return (
    <>
      <Migalhas itens={[{ rotulo: tr('Auditoria', 'Audit'), para: '/auditoria/riscos' }, { rotulo: tr('Riscos', 'Risks'), para: '/auditoria/riscos' }, { rotulo: a.codigo }]} />
      <CabecalhoPagina titulo={<Dica texto={explicar('Caso de auditoria', 'auditoria')}><span>{`${a.codigo} · ${ROTULO_TIPO[a.tipo]}`}</span></Dica>}
        pergunta={tr('Confirmo, descarto ou recupero, e com qual prova?', 'Do I confirm, dismiss or recover, and with what proof?')}
        extra={(
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-tinta-2">
              <SeloSituacao a={a} />
              <SeloScore score={a.score} />
              <span><b className="text-tinta">{a.cliente}</b> · {a.cidade}/{a.uf} · {tr('vendedor', 'sales rep')} {a.vendedor ?? tr('n/d', 'n/a')}</span>
              <Dica texto={explicar('Valor em risco do caso', 'auditoria')}><span className="num">{tr('Valor em risco', 'Value at risk')} <b className="text-tinta">{brlCheio(a.valor_em_risco)}</b></span></Dica>
              {a.aberto && a.prazo ? <BadgePrazo {...prazoSla(a.prazo)} /> : <Dica texto={explicar('Prazo do caso', 'auditoria')}><span>{a.prazo ? tr(`Prazo ${data(a.prazo)}`, `Due ${data(a.prazo)}`) : tr('Sem prazo', 'No due date')}</span></Dica>}
              <Dica texto={explicar('Detectado em', 'auditoria')}><span>{tr('Detectado em', 'Detected on')} {data(a.detectada_em)}</span></Dica>
            </div>
            <ChipsSinais sinais={a.sinais} />
          </div>
        )}
        acoes={<LinkAcento para="/auditoria/trilha">{tr('Ver na trilha', 'View in audit trail')}</LinkAcento>} />

      {a.em_extracao && a.aberto && (
        <div className="flex items-start gap-3 rounded-md bg-atencao-bg p-4 text-[14px]">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none text-atencao" />
          <span>{tr('O item está na extração para NC e a nota ainda não foi emitida: dá para reter antes da emissão.', 'The item is in the credit note extraction and the note has not been issued yet: it can be put on hold before issuance.')}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <EvidenciasCaso a={a} />
        <div className="flex flex-col gap-6">
          <PainelCaso key={a.id} a={a} />
          {a.exige_diretoria && a.aberto && <Nota>{tr('Regra: quem aprovou o item original não decide sozinho. O Controller validou este item, então a Diretoria confirma a decisão.', 'Rule: whoever approved the original item does not decide alone. The Controller validated this item, so Leadership confirms the decision.')}</Nota>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <LinhaDoTempo codigo={a.codigo} />
        <Ligados a={a} />
      </div>
    </>
  )
}
