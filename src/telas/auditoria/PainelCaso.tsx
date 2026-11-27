/**
 * Decisão do caso: Confirmar e recuperar, Confirmar sem recuperação ou Descartar, sempre com motivo.
 * Só o Controller decide; quando o Controller validou o item original, a Diretoria confirma.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Check, CheckCircle2, RotateCcw, X } from 'lucide-react'
import { Botao, CabecalhoCartao, Cartao, Nota, StatusBadge, cx } from '@/componentes/base'
import {
  DECISAO, FORMA, STATUS, aguardaDiretoria, useConfirmarAnomalia, useDecidirAnomalia, type AnomaliaLinha, type Decisao,
  type FormaRecuperacao,
} from '@/dados/auditoria'
import { brlCheio, data } from '@/lib/formato'
import { EN, LOCALE, tr } from '@/lib/idioma'
import { mensagemDeErro } from '@/lib/supabase'
import { NOME_PAPEL } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'
import { Termo } from '@/componentes/Dica'
import { dataDoInstante } from './comum'

const LIMITE = 500

/** Forma de recuperação sugerida por tipo de caso [proposta]. */
const FORMA_SUGERIDA: Record<AnomaliaLinha['tipo'], FormaRecuperacao> = {
  geotag_distante: 'reter_extracao', evidencia_repetida: 'reter_extracao', queda_apos_apuracao: 'reter_extracao',
  prebate_sem_devolucao: 'compensar_verba', base_paralela: 'compensar_verba', evidencia_invalida: 'cancelar_acao',
}

const ICONE: Record<Decisao, typeof Check> = { confirmar_recuperar: Check, confirmar_sem_recuperacao: Check, descartar: X }

function Mensagem({ texto }: { texto: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <p ref={ref} tabIndex={-1} role="status" aria-live="polite" className="flex items-start gap-2 text-[15px] outline-none">
        <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 flex-none text-ok" />{texto}
      </p>
    </Cartao>
  )
}

function ResumoDecisao({ decisao, forma, valor, motivo }: { decisao: Decisao; forma: FormaRecuperacao | null; valor: number | null; motivo: string | null }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[14px]">
      <dt className="text-tinta-2"><Termo contexto="auditoria-decisao">{tr('Decisão', 'Decision')}</Termo></dt><dd><b>{DECISAO[decisao].rotulo}</b></dd>
      {decisao === 'confirmar_recuperar' && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">{tr('Forma', 'Method')}</Termo></dt><dd>{forma ? FORMA[forma] : tr('n/d', 'n/a')}</dd></>}
      {decisao === 'confirmar_recuperar' && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">{tr('Valor', 'Amount')}</Termo></dt><dd className="num">{brlCheio(valor)}</dd></>}
      {motivo && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">{tr('Motivo', 'Reason')}</Termo></dt><dd>“{motivo}”</dd></>}
    </dl>
  )
}

/** Caso já decidido: o que foi feito, por quem e quando. */
function Decidido({ a }: { a: AnomaliaLinha }) {
  const valor = Number(a.valor_recuperado) + Number(a.valor_evitado)
  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <CabecalhoCartao titulo={tr('Decisão', 'Decision')} contexto="auditoria" />
      <p className="mb-3 text-[14px]"><StatusBadge tom={STATUS[a.status].tom} contexto="auditoria">{STATUS[a.status].rotulo}</StatusBadge>{' '}
        {tr('em', 'on')} {data(a.decidida_em)} {tr('por', 'by')} {a.decidida_por ?? tr('n/d', 'n/a')}{a.decidida_papel ? ` (${NOME_PAPEL[a.decidida_papel] ?? a.decidida_papel})` : ''}</p>
      {a.decisao ? <ResumoDecisao decisao={a.decisao} forma={a.forma_recuperacao} valor={valor} motivo={a.motivo} /> : null}
      {a.confirmacao_status === 'confirmada' && <div className="mt-3"><Nota>{tr(`Confirmada pela Diretoria (${a.respondida_por}) em ${dataDoInstante(a.respondida_em)}.`, `Confirmed by Leadership (${a.respondida_por}) on ${dataDoInstante(a.respondida_em)}.`)}</Nota></div>}
      {Number(a.valor_evitado) > 0 && <div className="mt-2"><Nota>{tr(`${brlCheio(a.valor_evitado)} retidos antes da nota de crédito (valor evitado).`, `${brlCheio(a.valor_evitado)} put on hold before the credit note (amount avoided).`)}</Nota></div>}
    </Cartao>
  )
}

/** Decisão do Controller aguardando a Diretoria: a Diretoria confirma ou devolve; os demais acompanham. */
function AguardandoDiretoria({ a, aoConcluir }: { a: AnomaliaLinha; aoConcluir: (texto: string) => void }) {
  const perfil = usePerfil()
  const confirmar = useConfirmarAnomalia()
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const idMotivo = useId()
  const ehDiretoria = perfil.papel === 'diretoria'

  async function responder(sim: boolean) {
    setErro(null)
    try {
      const r = await confirmar.mutateAsync({ codigo: a.codigo, confirmar: sim, motivo: sim ? undefined : motivo.trim() })
      aoConcluir(r === 'devolvida' ? tr('Decisão devolvida ao Controller, com o seu motivo.', 'Decision sent back to the Controller, with your reason.')
        : tr(`Decisão confirmada. Caso ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decidido'}.`, `Decision confirmed. Case ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decided'}.`))
    } catch (x) {
      setErro(mensagemDeErro(x))
    }
  }

  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <CabecalhoCartao titulo={ehDiretoria ? tr('Confirme a decisão do Controller', 'Confirm the Controller decision') : tr('Aguardando a Diretoria', 'Waiting on Leadership')} contexto="auditoria"
        sub={tr(`O Controller validou o item original; ${a.proposta_por ?? 'o Controller'} decidiu em ${dataDoInstante(a.proposta_em)}`,
          `The Controller validated the original item; ${a.proposta_por ?? 'the Controller'} decided on ${dataDoInstante(a.proposta_em)}`)} />
      {a.proposta_decisao && <ResumoDecisao decisao={a.proposta_decisao} forma={a.proposta_forma} valor={a.proposta_valor} motivo={a.proposta_motivo} />}
      {!ehDiretoria && <div className="mt-3"><Nota>{tr('Quem confirma: Diretoria.', 'Confirmed by: Leadership.')}</Nota></div>}
      {ehDiretoria && (
        <div className="mt-4 flex flex-col gap-3">
          {!devolvendo ? (
            <div className="flex flex-wrap gap-2">
              <Botao variante="primario" icone={<Check aria-hidden className="h-4 w-4" />} carregando={confirmar.isPending} onClick={() => void responder(true)}>
                {a.proposta_decisao ? tr(`Confirmar a decisão: ${DECISAO[a.proposta_decisao].rotulo}`, `Confirm the decision: ${DECISAO[a.proposta_decisao].rotulo}`) : tr('Confirmar a decisão', 'Confirm the decision')}
              </Botao>
              <Botao variante="secundario" icone={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => setDevolvendo(true)}>{tr('Devolver ao Controller', 'Send back to the Controller')}</Botao>
            </div>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-[14px]">
                <span className="font-semibold">{tr('Por que a decisão volta?', 'Why is the decision going back?')}</span>
                <textarea id={idMotivo} value={motivo} onChange={(x) => setMotivo(x.target.value)} rows={3} maxLength={LIMITE}
                  className="rounded-md bg-superficie p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
                <span className="num text-right text-[12px] text-tinta-3">{motivo.length}/{LIMITE}</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Botao variante="primario" disabled={!motivo.trim()} carregando={confirmar.isPending} onClick={() => void responder(false)}>{tr('Devolver com este motivo', 'Send back with this reason')}</Botao>
                <Botao variante="fantasma" onClick={() => setDevolvendo(false)}>{tr('Voltar', 'Back')}</Botao>
              </div>
            </>
          )}
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-md bg-critico-bg p-3 text-[14px] text-critico">{tr('Não gravamos a resposta', 'We did not save the response')}: {erro}</p>}
    </Cartao>
  )
}

/** Valor no formato do idioma para o campo: 12000.5 → "12.000,50" (em inglês, "12,000.50"). */
function valorParaCampo(v: number): string {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(v)
}

/** Lê o campo com vírgula decimal e ponto só como milhar: "12.000,50" → 12000.5; vazio ou inválido → NaN. Em inglês, o inverso. */
function valorDoCampo(texto: string): number {
  const t = texto.trim()
  if (EN) {
    if (!/^\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN
    return Number(t.replace(/,/g, ''))
  }
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return Number.NaN
  return Number(t.replace(/\./g, '').replace(',', '.'))
}

function Formulario({ a, aoConcluir }: { a: AnomaliaLinha; aoConcluir: (texto: string) => void }) {
  const decidir = useDecidirAnomalia()
  const [escolha, setEscolha] = useState<Decisao | null>(null)
  const [forma, setForma] = useState<FormaRecuperacao>(FORMA_SUGERIDA[a.tipo])
  const [valor, setValor] = useState(valorParaCampo(Number(a.valor_em_risco)))
  const [motivo, setMotivo] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const idFalta = useId()

  const valorNum = valorDoCampo(valor)
  const valorOk = escolha !== 'confirmar_recuperar' || (Number.isFinite(valorNum) && valorNum > 0 && valorNum <= Number(a.valor_em_risco))
  const motivoOk = motivo.trim().length > 0 && motivo.length <= LIMITE
  const falta = !motivoOk ? tr('Escreva o motivo da decisão.', 'Write the reason for the decision.')
    : !valorOk ? tr(`Informe um valor entre R$ 1 e ${brlCheio(a.valor_em_risco)}.`, `Enter an amount between R$ 1 and ${brlCheio(a.valor_em_risco)}.`) : null

  async function gravar() {
    if (!escolha) return
    setErro(null)
    try {
      const r = await decidir.mutateAsync({ codigo: a.codigo, decisao: escolha, motivo: motivo.trim(),
        forma: escolha === 'confirmar_recuperar' ? forma : undefined, valor: escolha === 'confirmar_recuperar' ? valorNum : undefined })
      aoConcluir(r === 'aguardando_diretoria' ? tr('Decisão registrada e enviada à Diretoria para confirmação.', 'Decision recorded and sent to Leadership for confirmation.')
        : tr(`Caso ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decidido'}. A decisão entrou na trilha de auditoria.`,
          `Case ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decided'}. The decision was added to the audit trail.`))
    } catch (x) {
      setConfirmando(false)
      setErro(mensagemDeErro(x))
    }
  }

  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <CabecalhoCartao titulo={tr('Sua decisão', 'Your decision')} contexto="auditoria" sub={tr('Você decide como Controller', 'You decide as Controller')} />
      {a.confirmacao_status === 'devolvida' && (
        <p className="mb-3 rounded-md bg-atencao-bg p-3 text-[14px]">{tr(`A Diretoria (${a.respondida_por}) devolveu a decisão anterior`, `Leadership (${a.respondida_por}) sent back the previous decision`)}: “{a.resposta_motivo}”</p>
      )}
      <div className="flex flex-col gap-2" role="group" aria-label={tr('Decisão', 'Decision')}>
        {(Object.keys(DECISAO) as Decisao[]).map((d) => {
          const Icone = ICONE[d]
          return (
            <button key={d} type="button" aria-pressed={escolha === d} onClick={() => { setEscolha(d); setConfirmando(false); setErro(null) }}
              className={cx('flex items-start gap-2 rounded-md p-3 text-left text-[14px] shadow-[inset_0_0_0_1px_var(--c-linha)] hover:bg-superficie-2',
                escolha === d && 'bg-acento-suave shadow-[inset_0_0_0_1px_var(--c-acento-medio)]')}>
              <Icone aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
              <span><b><Termo contexto="auditoria">{DECISAO[d].rotulo}</Termo></b><span className="block text-[13px] text-tinta-2">{DECISAO[d].efeito}</span></span>
            </button>
          )
        })}
      </div>

      {escolha === 'confirmar_recuperar' && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[14px]">
            <span className="font-semibold"><Termo contexto="auditoria">{tr('Forma de recuperação', 'Recovery method')}</Termo></span>
            <select value={forma} onChange={(e) => setForma(e.target.value as FormaRecuperacao)}
              className="h-9 rounded-sm bg-superficie px-2 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
              {(Object.keys(FORMA) as FormaRecuperacao[]).map((x) => <option key={x} value={x}>{FORMA[x]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[14px]">
            <span className="font-semibold"><Termo contexto="auditoria">{tr('Valor a recuperar (R$)', 'Amount to recover (R$)')}</Termo></span>
            <input type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ''))} aria-invalid={!valorOk}
              className="num h-9 rounded-sm bg-superficie px-2 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
          </label>
        </div>
      )}

      {escolha && (
        <label className="mt-3 flex flex-col gap-1.5 text-[14px]">
          <span className="font-semibold"><Termo contexto="auditoria">{tr('Motivo', 'Reason')}</Termo></span>
          <textarea value={motivo} onChange={(x) => setMotivo(x.target.value)} rows={3} maxLength={LIMITE}
            className="rounded-md bg-superficie p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
          <span className="num text-right text-[12px] text-tinta-3">{motivo.length}/{LIMITE} · {tr('entra na trilha de auditoria', 'goes into the audit trail')}</span>
        </label>
      )}

      {escolha && (
        <div className="mt-4 flex flex-col gap-3 rounded-md bg-superficie-2 p-4">
          <p aria-live="polite" className="text-[14px]">
            {escolha === 'confirmar_recuperar'
              ? `${DECISAO[escolha].rotulo}: ${brlCheio(valorNum || 0)} ${tr('por', 'by')} ${`${FORMA[forma].charAt(0).toLowerCase()}${FORMA[forma].slice(1)}`}.`
              : DECISAO[escolha].efeito}
            {a.exige_diretoria && tr(' Como o Controller validou o item original, a decisão só vale depois da confirmação da Diretoria.',
              ' Because the Controller validated the original item, the decision only takes effect after Leadership confirms it.')}
          </p>
          {!confirmando ? (
            <Botao variante="primario" disabled={Boolean(falta)} aria-describedby={falta ? idFalta : undefined} onClick={() => setConfirmando(true)}>{tr('Continuar', 'Continue')}</Botao>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Botao variante="primario" carregando={decidir.isPending} onClick={() => void gravar()}>{a.exige_diretoria ? tr('Enviar à Diretoria', 'Send to Leadership') : tr('Gravar decisão', 'Save decision')}</Botao>
              <Botao variante="fantasma" onClick={() => setConfirmando(false)}>{tr('Voltar', 'Back')}</Botao>
            </div>
          )}
          {falta && <span id={idFalta} className="text-[13px] text-tinta-2">{falta}</span>}
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-md bg-critico-bg p-3 text-[14px] text-critico">{tr(`Não gravamos a decisão: ${erro} O motivo continua aqui; tente de novo.`, `We did not save the decision: ${erro} Your reason is still here; try again.`)}</p>}
    </Cartao>
  )
}

export function PainelCaso({ a }: { a: AnomaliaLinha }) {
  const perfil = usePerfil()
  // a mensagem fica aqui: depois de gravar, o caso recarrega e o painel troca de estado
  const [feito, setFeito] = useState<string | null>(null)
  if (feito) return <Mensagem texto={feito} />
  if (!a.aberto) return <Decidido a={a} />
  if (aguardaDiretoria(a)) return <AguardandoDiretoria a={a} aoConcluir={setFeito} />
  if (perfil.papel === 'controller') return <Formulario a={a} aoConcluir={setFeito} />
  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <CabecalhoCartao titulo={tr('Aguardando Controller', 'Waiting on Controller')} contexto="auditoria" />
      <p className="text-[14px]">{tr('Quem decide', 'Decided by')}: <b>Controller</b>{a.exige_diretoria
        ? tr(', com confirmação da Diretoria (o Controller validou o item original)', ', with confirmation from Leadership (the Controller validated the original item)') : ''}.</p>
      <div className="mt-2"><Nota>{tr('Você vê o caso em modo leitura.', 'You see the case in read-only mode.')}</Nota></div>
    </Cartao>
  )
}
