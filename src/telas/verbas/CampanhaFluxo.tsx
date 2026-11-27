/**
 * Fluxo da campanha na P1: rascunho → aprovação em paralelo → publicada → aguardando agreements → ativa.
 * Usado no detalhe da campanha e no painel lateral da Central de Pendências.
 */
import { useState } from 'react'
import { Check, Clock, OctagonAlert, X } from 'lucide-react'
import {
  BadgePrazo, Botao, CabecalhoCartao, Cartao, Carregando, Erro, EstadoVazio, LinkAcento, Nota, StatusBadge, Stepper, cx, type Passo,
} from '@/componentes/base'
import { Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { data, dataCurta, pct } from '@/lib/formato'
import { prazoSla } from '@/lib/datas'
import { useAviso } from '@/shell/aviso'
import { usePerfil } from '@/lib/sessao'
import {
  FORMATO_ID, STATUS_CAMPANHA, useAprovacoesCampanha, useCampanhaP1, useDecidirCampanha, useEnviarCampanha, useInformarIdCampanha,
  type AprovacaoCampanha, type CampanhaP1,
} from './campanhaDados'

const CTX = 'campanhas-fluxo'
const METRICA: Record<string, string> = { litros: 'litros', litros_premium: 'litros de linhas premium' }

/** Etapas gerais da campanha (a aprovação é um passo só, com os quatro aprovadores em paralelo). */
export function passosDaCampanha(c: CampanhaP1): Passo[] {
  const ordem = ['rascunho', 'em_aprovacao', 'publicada', 'ativa']
  const i = c.status === 'reprovada' ? 1 : Math.max(0, ordem.indexOf(c.status === 'apurada' || c.status === 'encerrada' ? 'ativa' : c.status))
  const estado = (k: number): Passo['estado'] => (c.status === 'reprovada' && k === 1 ? 'recusado' : k < i || (k === 3 && i === 3) ? 'feito' : k === i ? 'atual' : 'futuro')
  return [
    { titulo: 'Criada', detalhe: `${c.criada_por ?? 'n/d'}${c.criada_em ? `, ${dataCurta(c.criada_em)}` : ''}`, estado: estado(0) },
    { titulo: 'Aprovação em paralelo', detalhe: c.status === 'reprovada' ? 'Reprovada' : `${c.aprovadas} de ${c.etapas || 4} aprovaram`, estado: estado(1),
      selo: c.status === 'em_aprovacao' && c.prazo_pendente ? <BadgePrazo {...prazoSla(c.prazo_pendente)} /> : undefined },
    { titulo: 'Aguardando agreements', detalhe: c.publicada_em ? `Publicada ${dataCurta(c.publicada_em)}; Operações cria no ERP` : 'Operações cria no ERP e informa o ID', estado: estado(2) },
    { titulo: 'Ativa', detalhe: c.id_operacoes ? `ID ${c.id_operacoes}` : 'Com o ID de Operações', estado: estado(3) },
  ]
}

const TOM_APROVACAO: Record<AprovacaoCampanha['status'], { rotulo: string; tom: 'ok' | 'critico' | 'atencao' | 'neutro' | 'info'; icone: typeof Check }> = {
  aprovado: { rotulo: 'Aprovou', tom: 'ok', icone: Check },
  reprovado: { rotulo: 'Reprovou', tom: 'critico', icone: X },
  pendente: { rotulo: 'Pendente', tom: 'atencao', icone: Clock },
  ciencia: { rotulo: 'Para ciência', tom: 'neutro', icone: Clock },
  ciente: { rotulo: 'Ciente, ID informado', tom: 'ok', icone: Check },
}

/** Os aprovadores em paralelo e Operações em ciência, cada um com status em ícone e palavra. */
export function AprovacoesParalelas({ itens }: { itens: AprovacaoCampanha[] }) {
  if (itens.length === 0) return <p className="text-[13px] text-tinta-2">Campanha anterior ao fluxo de aprovação da P1: sem etapas registradas.</p>
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Aprovadores em paralelo">
      {itens.map((a) => {
        // a etapa da área de quem criou conta como aprovada no envio
        const st = a.ao_criar ? { ...TOM_APROVACAO[a.status], rotulo: 'Aprovou ao criar' } : TOM_APROVACAO[a.status]
        return (
          <li key={a.id} className={cx('flex flex-col gap-1.5 rounded-md p-3 shadow-[inset_0_0_0_1px_var(--c-linha)]', a.status === 'pendente' && a.pode_decidir && 'bg-acento-suave shadow-[inset_0_0_0_1px_var(--c-acento-medio)]')}>
            <b className="text-[14px]"><Termo contexto={CTX}>{a.etapa_rotulo}</Termo></b>
            <StatusBadge tom={st.tom} icone={st.icone} contexto={CTX}>{st.rotulo}</StatusBadge>
            <span className="text-[12px] text-tinta-2">
              {a.aprovador ? `${a.aprovador}${a.decidido_em ? `, ${dataCurta(a.decidido_em)}` : ''}` : a.etapa === 'operacoes' ? 'Recebe ao publicar' : a.pode_decidir ? 'Você' : 'Na fila'}
            </span>
            {a.status === 'pendente' && a.prazo && <BadgePrazo {...prazoSla(a.prazo)} />}
            {a.motivo && <span className="text-[12px] text-tinta-2">“{a.motivo}”</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** Aprovar ou reprovar a etapa do perfil atual (a etapa de quem criou já entra aprovada; o banco confere). */
export function DecisaoCampanha({ c, aoDecidir }: { c: CampanhaP1; aoDecidir?: () => void }) {
  const avisar = useAviso()
  const decidir = useDecidirCampanha()
  const [reprovando, setReprovando] = useState(false)
  const [motivo, setMotivo] = useState('')
  if (!c.pode_decidir) return null
  async function confirmar(decisao: 'aprovar' | 'reprovar') {
    if (decisao === 'reprovar' && motivo.trim().length < 5) {
      avisar('Escreva o motivo (pelo menos 5 caracteres) para reprovar.', { tom: 'erro' })
      return
    }
    try {
      const novo = await decidir.mutateAsync({ codigo: c.codigo, decisao, motivo: decisao === 'reprovar' ? motivo.trim() : undefined })
      avisar(novo === 'publicada' ? `${c.nome} aprovada por todos e publicada. Operações recebeu o alerta para criar os agreements.`
        : novo === 'reprovada' ? `${c.nome} reprovada; quem criou recebe o motivo.` : `Sua aprovação foi registrada. ${c.nome} segue com os outros aprovadores.`)
      setReprovando(false)
      setMotivo('')
      aoDecidir?.()
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível registrar a decisão.', { tom: 'erro' })
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {reprovando && (
        <label className="flex flex-col gap-1 text-[13px] font-medium"><Termo contexto={CTX}>Motivo (obrigatório para reprovar)</Termo>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus placeholder="Ex.: taxa acima do que o orçamento do trimestre comporta"
            className="rounded-md bg-superficie p-3 text-[14px] font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {reprovando ? (
          <>
            <Botao variante="perigo" grande carregando={decidir.isPending} onClick={() => void confirmar('reprovar')}>Confirmar reprovação</Botao>
            <Botao grande onClick={() => { setReprovando(false); setMotivo('') }}>Cancelar</Botao>
          </>
        ) : (
          <>
            <Botao variante="primario" grande carregando={decidir.isPending} icone={<Check aria-hidden className="h-4 w-4" />} onClick={() => void confirmar('aprovar')}>Aprovar campanha</Botao>
            <Botao grande variante="perigo" icone={<X aria-hidden className="h-4 w-4" />} onClick={() => setReprovando(true)}>Reprovar</Botao>
          </>
        )}
      </div>
    </div>
  )
}

/** Operações informa o ID do agreement criado no ERP; a campanha vira ativa. */
export function InformarIdCampanha({ c, aoInformar }: { c: CampanhaP1; aoInformar?: () => void }) {
  const avisar = useAviso()
  const informar = useInformarIdCampanha()
  const [id, setId] = useState('')
  if (!c.pode_informar_id) return null
  const valor = id.trim().toUpperCase()
  const valido = FORMATO_ID.test(valor)
  async function confirmar() {
    try {
      await informar.mutateAsync({ codigo: c.codigo, id: valor })
      avisar(`ID ${valor} registrado. ${c.nome} está ativa.`)
      setId('')
      aoInformar?.()
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível registrar o ID.', { tom: 'erro' })
    }
  }
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (valido) void confirmar() }}>
      <label className="flex flex-col gap-1 text-[13px] font-medium"><Termo contexto={CTX}>ID do agreement no ERP</Termo>
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Ex.: OPA-2027-0001" aria-invalid={id.length > 0 && !valido} aria-describedby={`regra-id-${c.codigo}`}
          className="num h-10 w-[220px] rounded-sm bg-superficie px-3 font-normal uppercase shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
        <span id={`regra-id-${c.codigo}`} className="font-normal text-tinta-2">Letras, números e hífen, de 4 a 30 caracteres.</span>
      </label>
      <Botao type="submit" variante="primario" grande disabled={!valido} carregando={informar.isPending}>Informar ID e ativar</Botao>
    </form>
  )
}

function BotaoEnviarCampanha({ c }: { c: CampanhaP1 }) {
  const avisar = useAviso()
  const enviar = useEnviarCampanha()
  return (
    <Botao variante="primario" grande carregando={enviar.isPending} onClick={() => {
      enviar.mutateAsync(c.codigo).then(() => avisar(`${c.nome} enviada para aprovação em paralelo; a etapa da sua área ficou aprovada ao criar.`))
        .catch((e: unknown) => avisar(e instanceof Error ? e.message : 'Não foi possível enviar.', { tom: 'erro' }))
    }}>Enviar para aprovação</Botao>
  )
}

/** Ficha da campanha: o que foi pedido (tipo, período, taxa, métrica). */
export function FichaCampanha({ c }: { c: CampanhaP1 }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>Tipo</Termo></dt><dd className="font-semibold">{c.tipo_nome}{c.caminho ? ` · caminho ${c.caminho}` : ''}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>Período</Termo></dt><dd className="num font-semibold">{data(c.inicio)} a {data(c.fim)}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>Taxa base</Termo></dt><dd className="num font-semibold">{pct(c.taxa_base, 1)} {['REBATE', 'VOLUME_GROWTH'].includes(c.tipo_verba) ? '× multiplicador do segmento' : 'do faturado ao bater a meta'}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>Meta em</Termo></dt><dd className="font-semibold">{METRICA[c.metrica] ?? c.metrica}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>ID de Operações</Termo></dt><dd className="num font-semibold">{c.id_operacoes ?? <span className="font-normal text-tinta-2">ainda não informado</span>}</dd></div>
      <div className="sm:col-span-2 lg:col-span-3"><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX}>Descrição</Termo></dt><dd>{c.descricao ?? <span className="text-tinta-2">sem descrição</span>}</dd></div>
    </dl>
  )
}

/** Detalhe de campanha ainda sem apuração: ficha, etapas, aprovadores e a ação do perfil. */
export function CampanhaEmFluxo({ c }: { c: CampanhaP1 }) {
  const perfil = usePerfil()
  const aprov = useAprovacoesCampanha(c.codigo)
  const st = STATUS_CAMPANHA[c.status] ?? { rotulo: c.status_rotulo, tom: 'neutro' as const }
  const pergunta = c.status === 'publicada' ? 'Os agreements já foram criados no ERP?' : c.status === 'reprovada' ? 'Por que a campanha foi reprovada?' : 'Quem já aprovou e quem falta?'
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight tracking-[-0.028em]">{c.nome}</h1>
          <p className="mt-2 text-[15px] text-tinta-2">{pergunta}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-tinta-3"><StatusBadge tom={st.tom} contexto="campanhas">{st.rotulo}</StatusBadge><span className="num">{c.codigo}</span> · criada por {c.criada_por ?? 'n/d'}</p>
          {c.pode_decidir && <p className="mt-2 font-medium text-acento-forte"><Termo contexto={CTX}>Sua aprovação está pendente.</Termo></p>}
        </div>
        {c.pode_decidir && <DecisaoCampanha c={c} />}
        {c.status === 'rascunho' && c.criada_por === perfil.nome && <BotaoEnviarCampanha c={c} />}
      </header>
      <Cartao rotulo="Etapas da campanha">
        <CabecalhoCartao titulo="Etapas da campanha" contexto={CTX} sub="Trade Marketing, RGM ou Pricing, Controller e Diretoria Comercial aprovam em paralelo (a etapa da área de quem criou já entra aprovada); Operações recebe para ciência e cria os agreements" />
        <Stepper passos={passosDaCampanha(c)} />
        <div className="mt-6">
          {aprov.error ? <Erro mensagem={(aprov.error as Error).message} /> : !aprov.data ? <Carregando /> : <AprovacoesParalelas itens={aprov.data} />}
        </div>
        {c.status === 'publicada' && (
          <div className="mt-6 rounded-md bg-atencao-bg p-4">
            <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><OctagonAlert aria-hidden className="h-4 w-4" />Aguardando agreements: a campanha só fica ativa com o ID de Operações.</p>
            {c.pode_informar_id ? <InformarIdCampanha c={c} /> : <p className="text-[13px] text-tinta-2">Operações cria os agreements no ERP e informa o ID aqui.</p>}
          </div>
        )}
      </Cartao>
      <Cartao rotulo="O que foi pedido">
        <CabecalhoCartao titulo="O que foi pedido" contexto={CTX} />
        <FichaCampanha c={c} />
        <div className="mt-4"><Nota>Depois de aprovada, não há aprovação de pagamento: a apuração vira ação liberada (Rebate e Crescimento de volume) ou saldo de contrato (Co-Op e Display).</Nota></div>
      </Cartao>
    </>
  )
}

/** Painel lateral da Central de Pendências: decidir a campanha sem sair da fila. */
export function PainelCampanha({ codigo, aoFechar }: { codigo: string; aoFechar: () => void }) {
  const q = useCampanhaP1(codigo)
  const aprov = useAprovacoesCampanha(codigo)
  const c = q.data
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={c ? c.nome : codigo}
      sub={c ? `${c.tipo_nome} · ${data(c.inicio)} a ${data(c.fim)} · taxa ${pct(c.taxa_base, 1)} · criada por ${c.criada_por ?? 'n/d'}` : undefined}
      rodape={c ? (
        <div className="flex w-full flex-col gap-3">
          <DecisaoCampanha c={c} aoDecidir={aoFechar} />
          <InformarIdCampanha c={c} aoInformar={aoFechar} />
          <LinkAcento para={`/verbas/campanhas/${c.codigo}`}>Abrir página completa</LinkAcento>
        </div>
      ) : undefined}>
      {q.error ? <Erro mensagem={(q.error as Error).message} /> : q.isLoading ? <Carregando /> : !c ? <EstadoVazio titulo={`Campanha ${codigo} não encontrada.`} /> : (
        <>
          <section aria-label="Aprovadores"><h3 className="mb-3 text-[14px]"><Termo contexto={CTX}>Aprovadores em paralelo</Termo></h3>
            {aprov.data ? <AprovacoesParalelas itens={aprov.data} /> : <Carregando />}
          </section>
          <section aria-label="O que foi pedido"><h3 className="mb-3 text-[14px]"><Termo contexto={CTX}>O que foi pedido</Termo></h3><FichaCampanha c={c} /></section>
          <Nota>Aprovada por todos, a campanha é publicada e Operações recebe o alerta para criar os agreements no ERP. Depois do atingimento não há aprovação de pagamento{['REBATE', 'VOLUME_GROWTH'].includes(c.tipo_verba) ? '' : '; o saldo de cada cliente vale 3 meses depois do fim do trimestre'}.</Nota>
        </>
      )}
    </PainelLateral>
  )
}
