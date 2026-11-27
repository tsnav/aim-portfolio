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
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'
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
const METRICA: Record<string, string> = { litros: tr('litros', 'liters'), litros_premium: tr('litros de linhas premium', 'liters of premium lines') }

/** Etapas gerais da campanha (a aprovação é um passo só, com os quatro aprovadores em paralelo). */
export function passosDaCampanha(c: CampanhaP1): Passo[] {
  const ordem = ['rascunho', 'em_aprovacao', 'publicada', 'ativa']
  const i = c.status === 'reprovada' ? 1 : Math.max(0, ordem.indexOf(c.status === 'apurada' || c.status === 'encerrada' ? 'ativa' : c.status))
  const estado = (k: number): Passo['estado'] => (c.status === 'reprovada' && k === 1 ? 'recusado' : k < i || (k === 3 && i === 3) ? 'feito' : k === i ? 'atual' : 'futuro')
  return [
    { titulo: tr('Criada', 'Created'), detalhe: `${c.criada_por ?? tr('n/d', 'n/a')}${c.criada_em ? `, ${dataCurta(c.criada_em)}` : ''}`, estado: estado(0) },
    { titulo: tr('Aprovação em paralelo', 'Parallel approval'), detalhe: c.status === 'reprovada' ? tr('Reprovada', 'Rejected') : tr(`${c.aprovadas} de ${c.etapas || 4} aprovaram`, `${c.aprovadas} of ${c.etapas || 4} approved`), estado: estado(1),
      selo: c.status === 'em_aprovacao' && c.prazo_pendente ? <BadgePrazo {...prazoSla(c.prazo_pendente)} /> : undefined },
    { titulo: tr('Aguardando agreements', 'Awaiting agreements'), detalhe: c.publicada_em ? tr(`Publicada ${dataCurta(c.publicada_em)}; Operações cria no ERP`, `Published ${dataCurta(c.publicada_em)}; Operations creates them in the ERP`) : tr('Operações cria no ERP e informa o ID', 'Operations creates them in the ERP and enters the ID'), estado: estado(2) },
    { titulo: tr('Ativa', 'Active'), detalhe: c.id_operacoes ? `ID ${c.id_operacoes}` : tr('Com o ID de Operações', 'Once the Operations ID is in'), estado: estado(3) },
  ]
}

/** `chave`: rótulo em português, usado para achar a dica no glossário. */
const TOM_APROVACAO: Record<AprovacaoCampanha['status'], { chave: string; rotulo: string; tom: 'ok' | 'critico' | 'atencao' | 'neutro' | 'info'; icone: typeof Check }> = {
  aprovado: { chave: 'Aprovou', rotulo: tr('Aprovou', 'Approved'), tom: 'ok', icone: Check },
  reprovado: { chave: 'Reprovou', rotulo: tr('Reprovou', 'Rejected'), tom: 'critico', icone: X },
  pendente: { chave: 'Pendente', rotulo: tr('Pendente', 'Pending'), tom: 'atencao', icone: Clock },
  ciencia: { chave: 'Para ciência', rotulo: tr('Para ciência', 'For awareness'), tom: 'neutro', icone: Clock },
  ciente: { chave: 'Ciente, ID informado', rotulo: tr('Ciente, ID informado', 'Acknowledged, ID entered'), tom: 'ok', icone: Check },
}

/** Os aprovadores em paralelo e Operações em ciência, cada um com status em ícone e palavra. */
export function AprovacoesParalelas({ itens }: { itens: AprovacaoCampanha[] }) {
  if (itens.length === 0) return <p className="text-[13px] text-tinta-2">{tr('Campanha anterior ao fluxo de aprovação da P1: sem etapas registradas.', 'Campaign predates the P1 approval flow: no steps recorded.')}</p>
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label={tr('Aprovadores em paralelo', 'Parallel approvers')}>
      {itens.map((a) => {
        // a etapa da área de quem criou conta como aprovada no envio
        const st = a.ao_criar ? { ...TOM_APROVACAO[a.status], chave: 'Aprovou ao criar', rotulo: tr('Aprovou ao criar', 'Approved on creation') } : TOM_APROVACAO[a.status]
        return (
          <li key={a.id} className={cx('flex flex-col gap-1.5 rounded-md p-3 shadow-[inset_0_0_0_1px_var(--c-linha)]', a.status === 'pendente' && a.pode_decidir && 'bg-acento-suave shadow-[inset_0_0_0_1px_var(--c-acento-medio)]')}>
            <b className="text-[14px]"><Termo contexto={CTX}>{a.etapa_rotulo}</Termo></b>
            <StatusBadge tom={st.tom} icone={st.icone} contexto={CTX} dica={explicar(st.chave, CTX)}>{st.rotulo}</StatusBadge>
            <span className="text-[12px] text-tinta-2">
              {a.aprovador ? `${a.aprovador}${a.decidido_em ? `, ${dataCurta(a.decidido_em)}` : ''}` : a.etapa === 'operacoes' ? tr('Recebe ao publicar', 'Notified on publishing') : a.pode_decidir ? tr('Você', 'You') : tr('Na fila', 'In queue')}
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
      avisar(tr('Escreva o motivo (pelo menos 5 caracteres) para reprovar.', 'Enter a reason (at least 5 characters) to reject.'), { tom: 'erro' })
      return
    }
    try {
      const novo = await decidir.mutateAsync({ codigo: c.codigo, decisao, motivo: decisao === 'reprovar' ? motivo.trim() : undefined })
      avisar(novo === 'publicada' ? tr(`${c.nome} aprovada por todos e publicada. Operações recebeu o alerta para criar os agreements.`, `${c.nome} approved by everyone and published. Operations was alerted to create the agreements.`)
        : novo === 'reprovada' ? tr(`${c.nome} reprovada; quem criou recebe o motivo.`, `${c.nome} rejected; the creator receives the reason.`)
          : tr(`Sua aprovação foi registrada. ${c.nome} segue com os outros aprovadores.`, `Your approval was recorded. ${c.nome} moves on with the other approvers.`))
      setReprovando(false)
      setMotivo('')
      aoDecidir?.()
    } catch (e) {
      avisar(e instanceof Error ? e.message : tr('Não foi possível registrar a decisão.', 'Could not record the decision.'), { tom: 'erro' })
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {reprovando && (
        <label className="flex flex-col gap-1 text-[13px] font-medium"><Termo contexto={CTX} dica={explicar('Motivo (obrigatório para reprovar)', CTX)}>{tr('Motivo (obrigatório para reprovar)', 'Reason (required to reject)')}</Termo>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} autoFocus placeholder={tr('Ex.: taxa acima do que o orçamento do trimestre comporta', "E.g., rate above what the quarter's budget allows")}
            className="rounded-md bg-superficie p-3 text-[14px] font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {reprovando ? (
          <>
            <Botao variante="perigo" grande carregando={decidir.isPending} onClick={() => void confirmar('reprovar')}>{tr('Confirmar reprovação', 'Confirm rejection')}</Botao>
            <Botao grande onClick={() => { setReprovando(false); setMotivo('') }}>{tr('Cancelar', 'Cancel')}</Botao>
          </>
        ) : (
          <>
            <Botao variante="primario" grande carregando={decidir.isPending} icone={<Check aria-hidden className="h-4 w-4" />} onClick={() => void confirmar('aprovar')}>{tr('Aprovar campanha', 'Approve campaign')}</Botao>
            <Botao grande variante="perigo" icone={<X aria-hidden className="h-4 w-4" />} onClick={() => setReprovando(true)}>{tr('Reprovar', 'Reject')}</Botao>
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
      avisar(tr(`ID ${valor} registrado. ${c.nome} está ativa.`, `ID ${valor} recorded. ${c.nome} is active.`))
      setId('')
      aoInformar?.()
    } catch (e) {
      avisar(e instanceof Error ? e.message : tr('Não foi possível registrar o ID.', 'Could not record the ID.'), { tom: 'erro' })
    }
  }
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (valido) void confirmar() }}>
      <label className="flex flex-col gap-1 text-[13px] font-medium"><Termo contexto={CTX} dica={explicar('ID do agreement no ERP', CTX)}>{tr('ID do agreement no ERP', 'Agreement ID in the ERP')}</Termo>
        <input value={id} onChange={(e) => setId(e.target.value)} placeholder={tr('Ex.: OPA-2027-0001', 'E.g., OPA-2027-0001')} aria-invalid={id.length > 0 && !valido} aria-describedby={`regra-id-${c.codigo}`}
          className="num h-10 w-[220px] rounded-sm bg-superficie px-3 font-normal uppercase shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
        <span id={`regra-id-${c.codigo}`} className="font-normal text-tinta-2">{tr('Letras, números e hífen, de 4 a 30 caracteres.', 'Letters, numbers and hyphens, 4 to 30 characters.')}</span>
      </label>
      <Botao type="submit" variante="primario" grande disabled={!valido} carregando={informar.isPending}>{tr('Informar ID e ativar', 'Enter ID and activate')}</Botao>
    </form>
  )
}

function BotaoEnviarCampanha({ c }: { c: CampanhaP1 }) {
  const avisar = useAviso()
  const enviar = useEnviarCampanha()
  return (
    <Botao variante="primario" grande carregando={enviar.isPending} onClick={() => {
      enviar.mutateAsync(c.codigo).then(() => avisar(tr(`${c.nome} enviada para aprovação em paralelo; a etapa da sua área ficou aprovada ao criar.`, `${c.nome} sent for parallel approval; your area's step was approved on creation.`)))
        .catch((e: unknown) => avisar(e instanceof Error ? e.message : tr('Não foi possível enviar.', 'Could not send.'), { tom: 'erro' }))
    }}>{tr('Enviar para aprovação', 'Send for approval')}</Botao>
  )
}

/** Ficha da campanha: o que foi pedido (tipo, período, taxa, métrica). */
export function FichaCampanha({ c }: { c: CampanhaP1 }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('Tipo', CTX)}>{tr('Tipo', 'Type')}</Termo></dt><dd className="font-semibold">{c.tipo_nome}{c.caminho ? tr(` · caminho ${c.caminho}`, ` · path ${c.caminho}`) : ''}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('Período', CTX)}>{tr('Período', 'Period')}</Termo></dt><dd className="num font-semibold">{data(c.inicio)} {tr('a', 'to')} {data(c.fim)}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('Taxa base', CTX)}>{tr('Taxa base', 'Base rate')}</Termo></dt><dd className="num font-semibold">{pct(c.taxa_base, 1)} {['REBATE', 'VOLUME_GROWTH'].includes(c.tipo_verba) ? tr('× multiplicador do segmento', '× tier multiplier') : tr('do faturado ao bater a meta', 'of invoiced sales when the target is hit')}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('Meta em', CTX)}>{tr('Meta em', 'Target in')}</Termo></dt><dd className="font-semibold">{METRICA[c.metrica] ?? c.metrica}</dd></div>
      <div><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('ID de Operações', CTX)}>{tr('ID de Operações', 'Operations ID')}</Termo></dt><dd className="num font-semibold">{c.id_operacoes ?? <span className="font-normal text-tinta-2">{tr('ainda não informado', 'not entered yet')}</span>}</dd></div>
      <div className="sm:col-span-2 lg:col-span-3"><dt className="text-[12px] text-tinta-2"><Termo contexto={CTX} dica={explicar('Descrição', CTX)}>{tr('Descrição', 'Description')}</Termo></dt><dd>{c.descricao ?? <span className="text-tinta-2">{tr('sem descrição', 'no description')}</span>}</dd></div>
    </dl>
  )
}

/** Detalhe de campanha ainda sem apuração: ficha, etapas, aprovadores e a ação do perfil. */
export function CampanhaEmFluxo({ c }: { c: CampanhaP1 }) {
  const perfil = usePerfil()
  const aprov = useAprovacoesCampanha(c.codigo)
  const st = STATUS_CAMPANHA[c.status] ?? { rotulo: c.status_rotulo, tom: 'neutro' as const }
  const pergunta = c.status === 'publicada' ? tr('Os agreements já foram criados no ERP?', 'Have the agreements been created in the ERP yet?')
    : c.status === 'reprovada' ? tr('Por que a campanha foi reprovada?', 'Why was the campaign rejected?') : tr('Quem já aprovou e quem falta?', 'Who has approved, and who is still pending?')
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight tracking-[-0.028em]">{c.nome}</h1>
          <p className="mt-2 text-[15px] text-tinta-2">{pergunta}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-tinta-3"><StatusBadge tom={st.tom} contexto="campanhas">{st.rotulo}</StatusBadge><span className="num">{c.codigo}</span> · {tr('criada por', 'created by')} {c.criada_por ?? tr('n/d', 'n/a')}</p>
          {c.pode_decidir && <p className="mt-2 font-medium text-acento-forte"><Termo contexto={CTX} dica={explicar('Sua aprovação está pendente.', CTX)}>{tr('Sua aprovação está pendente.', 'Your approval is pending.')}</Termo></p>}
        </div>
        {c.pode_decidir && <DecisaoCampanha c={c} />}
        {c.status === 'rascunho' && c.criada_por === perfil.nome && <BotaoEnviarCampanha c={c} />}
      </header>
      <Cartao rotulo={tr('Etapas da campanha', 'Campaign steps')}>
        <CabecalhoCartao titulo={tr('Etapas da campanha', 'Campaign steps')} dica={explicar('Etapas da campanha', CTX)} contexto={CTX}
          sub={tr('Trade Marketing, RGM ou Pricing, Controller e Diretoria Comercial aprovam em paralelo (a etapa da área de quem criou já entra aprovada); Operações recebe para ciência e cria os agreements', "Trade Marketing, RGM or Pricing, Controller and the Commercial Director approve in parallel (the creator's area step starts approved); Operations is notified and creates the agreements")} />
        <Stepper passos={passosDaCampanha(c)} />
        <div className="mt-6">
          {aprov.error ? <Erro mensagem={(aprov.error as Error).message} /> : !aprov.data ? <Carregando /> : <AprovacoesParalelas itens={aprov.data} />}
        </div>
        {c.status === 'publicada' && (
          <div className="mt-6 rounded-md bg-atencao-bg p-4">
            <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><OctagonAlert aria-hidden className="h-4 w-4" />{tr('Aguardando agreements: a campanha só fica ativa com o ID de Operações.', 'Awaiting agreements: the campaign only becomes active once the Operations ID is in.')}</p>
            {c.pode_informar_id ? <InformarIdCampanha c={c} /> : <p className="text-[13px] text-tinta-2">{tr('Operações cria os agreements no ERP e informa o ID aqui.', 'Operations creates the agreements in the ERP and enters the ID here.')}</p>}
          </div>
        )}
      </Cartao>
      <Cartao rotulo={tr('O que foi pedido', 'What was requested')}>
        <CabecalhoCartao titulo={tr('O que foi pedido', 'What was requested')} dica={explicar('O que foi pedido', CTX)} contexto={CTX} />
        <FichaCampanha c={c} />
        <div className="mt-4"><Nota>{tr('Depois de aprovada, não há aprovação de pagamento: a apuração vira ação liberada (Rebate e Crescimento de volume) ou saldo de contrato (Co-Op e Display).', 'Once approved, there is no payment approval: settlement becomes a released action (Rebate and Volume Growth) or a contract balance (Co-Op and Display).')}</Nota></div>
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
      sub={c ? tr(`${c.tipo_nome} · ${data(c.inicio)} a ${data(c.fim)} · taxa ${pct(c.taxa_base, 1)} · criada por ${c.criada_por ?? 'n/d'}`, `${c.tipo_nome} · ${data(c.inicio)} to ${data(c.fim)} · rate ${pct(c.taxa_base, 1)} · created by ${c.criada_por ?? 'n/a'}`) : undefined}
      rodape={c ? (
        <div className="flex w-full flex-col gap-3">
          <DecisaoCampanha c={c} aoDecidir={aoFechar} />
          <InformarIdCampanha c={c} aoInformar={aoFechar} />
          <LinkAcento para={`/verbas/campanhas/${c.codigo}`}>{tr('Abrir página completa', 'Open full page')}</LinkAcento>
        </div>
      ) : undefined}>
      {q.error ? <Erro mensagem={(q.error as Error).message} /> : q.isLoading ? <Carregando /> : !c ? <EstadoVazio titulo={tr(`Campanha ${codigo} não encontrada.`, `Campaign ${codigo} not found.`)} /> : (
        <>
          <section aria-label={tr('Aprovadores', 'Approvers')}><h3 className="mb-3 text-[14px]"><Termo contexto={CTX} dica={explicar('Aprovadores em paralelo', CTX)}>{tr('Aprovadores em paralelo', 'Parallel approvers')}</Termo></h3>
            {aprov.data ? <AprovacoesParalelas itens={aprov.data} /> : <Carregando />}
          </section>
          <section aria-label={tr('O que foi pedido', 'What was requested')}><h3 className="mb-3 text-[14px]"><Termo contexto={CTX} dica={explicar('O que foi pedido', CTX)}>{tr('O que foi pedido', 'What was requested')}</Termo></h3><FichaCampanha c={c} /></section>
          <Nota>{EN
            ? `Once everyone approves, the campaign is published and Operations is alerted to create the agreements in the ERP. After the target is hit there is no payment approval${['REBATE', 'VOLUME_GROWTH'].includes(c.tipo_verba) ? '' : "; each customer's balance is valid for 3 months after the quarter ends"}.`
            : <>Aprovada por todos, a campanha é publicada e Operações recebe o alerta para criar os agreements no ERP. Depois do atingimento não há aprovação de pagamento{['REBATE', 'VOLUME_GROWTH'].includes(c.tipo_verba) ? '' : '; o saldo de cada cliente vale 3 meses depois do fim do trimestre'}.</>}</Nota>
        </>
      )}
    </PainelLateral>
  )
}
