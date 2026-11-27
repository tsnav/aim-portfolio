/** Auditoria · caso de anomalia: "Confirmo, descarto ou recupero, e com qual prova?". */
import { useParams } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight } from 'lucide-react'
import {
  BadgePrazo, CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, Nota, Timeline,
} from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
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
  const itens: ItemLigado[] = [{ tipo: 'Cliente', rotulo: `${a.cliente} · ${a.cidade}/${a.uf}`, para: `/clientes/${a.cliente_codigo}` }]
  if (a.acao_codigo) itens.push({ tipo: 'Ação', rotulo: `${a.acao_codigo} · ${a.tipo_verba ?? ''}`, para: `/verbas/acoes/${a.acao_codigo}` })
  if (a.tipo === 'prebate_sem_devolucao' && a.acao_codigo) itens.push({ tipo: 'Prebate', rotulo: a.acao_codigo, para: `/verbas/prebates?painel=${a.acao_codigo}` })
  if (a.claim_codigo) itens.push({ tipo: 'Claim', rotulo: a.claim_codigo, para: `/verbas/claims?painel=${a.claim_codigo}` })
  if (a.maquina_codigo) itens.push({ tipo: 'Máquina', rotulo: a.maquina_codigo, para: `/maquinas/${a.maquina_codigo}` })
  if (a.acao_id || a.claim_id) itens.push({ tipo: 'Saída para NC', rotulo: a.id_operacoes ? `Agreement ${a.id_operacoes}${a.em_extracao ? ' · em extração, aguardando NC' : ''}` : 'Extração e notas de crédito', para: '/verbas/saida-nc' })
  return itens
}

function Ligados({ a }: { a: AnomaliaLinha }) {
  const perfil = usePerfil()
  return (
    <Cartao rotulo="Itens ligados">
      <CabecalhoCartao titulo="Itens ligados" contexto="auditoria" sub={`Vendedor da conta: ${a.vendedor ?? 'n/d'}`} />
      <ul className="flex flex-col divide-y divide-linha text-[14px]">
        {itensLigados(a).map((it) => (
          <li key={`${it.tipo}-${it.para}`} className="flex items-center justify-between gap-3 py-2.5">
            <span><span className="block text-[12px] text-tinta-3"><Termo contexto="auditoria-ligado">{it.tipo}</Termo></span>{it.rotulo}</span>
            {podeAcessar(perfil.papel, it.para.split('?')[0])
              ? <LinkAcento para={it.para}>Abrir<ArrowUpRight aria-hidden className="ml-0.5 inline h-3.5 w-3.5" /></LinkAcento>
              : <span className="text-[12px] text-tinta-3"><Termo contexto="auditoria">fora do seu acesso</Termo></span>}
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
  else if (q.data.length === 0) corpo = <p className="text-[14px] text-tinta-2">Sem eventos visíveis nas tabelas de origem.</p>
  else {
    corpo = <Timeline itens={q.data.map((e) => {
      const quem = e.ator ? ` por ${e.ator}${e.papel ? ` (${nomePerfil(e.papel)})` : ''}` : e.papel ? ` por ${nomePerfil(e.papel)}` : ''
      return { quando: dataHora(e.quando), texto: <>{e.texto}{quem}</> }
    })} />
  }
  return (
    <Cartao rotulo="Linha do tempo">
      <CabecalhoCartao titulo="Linha do tempo" contexto="auditoria" sub="Montada das tabelas de origem e da trilha de auditoria" />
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
        <Migalhas itens={[{ rotulo: 'Auditoria', para: '/auditoria/riscos' }, { rotulo: 'Caso não encontrado' }]} />
        <CabecalhoPagina titulo="Caso não encontrado" />
        <EstadoVazio titulo="Nada para mostrar aqui" texto="O caso não existe ou está fora da sua região." acao={<LinkAcento para="/auditoria/riscos">Voltar aos riscos</LinkAcento>} />
      </>
    )
  }
  const a = q.data
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Auditoria', para: '/auditoria/riscos' }, { rotulo: 'Riscos', para: '/auditoria/riscos' }, { rotulo: a.codigo }]} />
      <CabecalhoPagina titulo={<Dica texto={explicar('Caso de auditoria', 'auditoria')}><span>{`${a.codigo} · ${ROTULO_TIPO[a.tipo]}`}</span></Dica>} pergunta="Confirmo, descarto ou recupero, e com qual prova?"
        extra={(
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-tinta-2">
              <SeloSituacao a={a} />
              <SeloScore score={a.score} />
              <span><b className="text-tinta">{a.cliente}</b> · {a.cidade}/{a.uf} · vendedor {a.vendedor ?? 'n/d'}</span>
              <Dica texto={explicar('Valor em risco do caso', 'auditoria')}><span className="num">Valor em risco <b className="text-tinta">{brlCheio(a.valor_em_risco)}</b></span></Dica>
              {a.aberto && a.prazo ? <BadgePrazo {...prazoSla(a.prazo)} /> : <Dica texto={explicar('Prazo do caso', 'auditoria')}><span>{a.prazo ? `Prazo ${data(a.prazo)}` : 'Sem prazo'}</span></Dica>}
              <Dica texto={explicar('Detectado em', 'auditoria')}><span>Detectado em {data(a.detectada_em)}</span></Dica>
            </div>
            <ChipsSinais sinais={a.sinais} />
          </div>
        )}
        acoes={<LinkAcento para="/auditoria/trilha">Ver na trilha</LinkAcento>} />

      {a.em_extracao && a.aberto && (
        <div className="flex items-start gap-3 rounded-md bg-atencao-bg p-4 text-[14px]">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none text-atencao" />
          <span>O item está na extração para NC e a nota ainda não foi emitida: dá para reter antes da emissão.</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <EvidenciasCaso a={a} />
        <div className="flex flex-col gap-6">
          <PainelCaso key={a.id} a={a} />
          {a.exige_diretoria && a.aberto && <Nota>Regra: quem aprovou o item original não decide sozinho. O Controller validou este item, então a Diretoria confirma a decisão.</Nota>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <LinhaDoTempo codigo={a.codigo} />
        <Ligados a={a} />
      </div>
    </>
  )
}
