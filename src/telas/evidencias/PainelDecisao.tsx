/** Decisão da evidência: Aceitar, Pedir ajuste ou Recusar com motivo, com confirmação do valor. */
import { useEffect, useId, useRef, useState } from 'react'
import { Check, CheckCircle2, RotateCcw, X } from 'lucide-react'
import { Botao, CabecalhoCartao, Cartao, Nota, cx } from '@/componentes/base'
import { Termo } from '@/componentes/Dica'
import { useDecidirEvidencia, veGeotagEvidencia, type CategoriaRecusa, type DecisaoEvidencia, type EvidenciaLinha } from '@/dados/evidencias'
import { brlCheio, data } from '@/lib/formato'
import { tr } from '@/lib/idioma'
import { mensagemDeErro } from '@/lib/supabase'
import { NOME_PAPEL } from '@/lib/perfis'
import { usePerfil } from '@/lib/sessao'

const LIMITE = 500
const VOLTAS_MAX = 2

/** Motivos de ajuste mais comuns, já em linguagem de parceiro. */
const MOTIVOS_AJUSTE = [
  tr('A foto está escura e não dá para ver o produto. Tire outra com mais luz.', 'The photo is too dark to see the product. Take another one with more light.'),
  tr('A foto não mostra a data. Envie outra em que a data apareça.', 'The photo does not show the date. Send another one where the date is visible.'),
  tr('Não dá para identificar a loja na foto. Inclua a fachada ou a placa da loja.', 'The store cannot be identified in the photo. Include the storefront or the store sign.'),
  tr('O material de ponto de venda não aparece na foto. Envie uma foto mais aberta da gôndola.', 'The point-of-sale material does not show in the photo. Send a wider shot of the shelf.'),
  tr('O período do documento não bate com o da ação. Envie o do período certo.', 'The document period does not match the action period. Send the one for the right period.'),
  tr('O arquivo está incompleto. Envie o documento com todas as páginas.', 'The file is incomplete. Send the document with all pages.'),
]

const RECUSA: Record<CategoriaRecusa, { rotulo: string; efeito: string; texto: string }> = {
  nao_executou: {
    rotulo: tr('Não executou', 'Not executed'), efeito: tr('A ação é cancelada e o saldo reservado volta para a verba.', 'The action is canceled and the reserved balance returns to the allowance.'),
    texto: tr('Não executou: a ação não aconteceu no período combinado e o valor voltou para a sua verba.', 'Not executed: the action did not happen in the agreed period and the amount went back to your allowance.'),
  },
  invalida: {
    rotulo: tr('Evidência inválida ou fraude', 'Invalid evidence or fraud'), efeito: tr('A verba expira e o caso vai para a Auditoria.', 'The allowance expires and the case goes to Audit.'),
    texto: tr('Evidência inválida: a foto não é da sua loja ou já tinha sido usada em outra ação. O caso foi para a Auditoria.', 'Invalid proof of execution: the photo is not from your store or was already used in another action. The case went to Audit.'),
  },
}

function confirmacao(d: DecisaoEvidencia, e: EvidenciaLinha, c: CategoriaRecusa): string {
  if (d === 'aceitar') return tr(`Aceitar libera ${brlCheio(e.valor)} da ${e.acao_codigo} para a extração da nota de crédito.`, `Accepting releases ${brlCheio(e.valor)} from ${e.acao_codigo} for credit note issuance.`)
  if (d === 'ajuste') return tr(`Pedir ajuste não libera ${brlCheio(e.valor)} até o parceiro reenviar (prazo de 15 dias). Esta é a volta ${e.voltas_ajuste + 1} de ${VOLTAS_MAX}.`,
    `Requesting changes holds ${brlCheio(e.valor)} until the partner resubmits (15-day deadline). This is round ${e.voltas_ajuste + 1} of ${VOLTAS_MAX}.`)
  return tr(`Recusar: ${RECUSA[c].efeito} Valor da ação: ${brlCheio(e.valor)}.`, `Reject: ${RECUSA[c].efeito} Action amount: ${brlCheio(e.valor)}.`)
}

export function PainelDecisao({ e }: { e: EvidenciaLinha }) {
  const perfil = usePerfil()
  const decidir = useDecidirEvidencia()
  const [escolha, setEscolha] = useState<DecisaoEvidencia | null>(null)
  const [motivo, setMotivo] = useState('')
  const [categoria, setCategoria] = useState<CategoriaRecusa>(e.status === 'suspeita' ? 'invalida' : 'nao_executou')
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [feito, setFeito] = useState<string | null>(null)
  const idBase = useId()
  const idSemAjuste = `${idBase}-sem-ajuste`
  const idFaltaMotivo = `${idBase}-falta-motivo`
  const confirmarRef = useRef<HTMLDivElement>(null)
  const feitoRef = useRef<HTMLParagraphElement>(null)

  // foco acompanha a etapa: no botão de confirmar ao abrir a confirmação e na mensagem final depois de gravar
  useEffect(() => {
    if (confirmando) confirmarRef.current?.querySelector('button')?.focus()
  }, [confirmando])
  useEffect(() => {
    if (feito) feitoRef.current?.focus()
  }, [feito])

  const decisores = e.decisores.map((p) => NOME_PAPEL[p] ?? p).join(tr(' ou ', ' or '))
  if (feito) {
    return (
      <Cartao rotulo={tr('Decisão', 'Decision')}>
        <p ref={feitoRef} tabIndex={-1} role="status" aria-live="polite" className="flex items-start gap-2 text-[15px] outline-none"><CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 flex-none text-ok" />{feito}</p>
      </Cartao>
    )
  }
  if (!['enviada', 'suspeita'].includes(e.status)) {
    return (
      <Cartao rotulo={tr('Decisão', 'Decision')}>
        <CabecalhoCartao titulo={tr('Decisão', 'Decision')} contexto="claims-evidencia" />
        <p className="text-[14px]">{e.status === 'ajuste'
          ? tr(`Ajuste pedido em ${data(e.decidida_em)} (volta ${e.voltas_ajuste} de ${VOLTAS_MAX}). O parceiro tem até ${data(e.prazo_parceiro)} para reenviar.`,
            `Changes requested on ${data(e.decidida_em)} (round ${e.voltas_ajuste} of ${VOLTAS_MAX}). The partner has until ${data(e.prazo_parceiro)} to resubmit.`)
          : e.status === 'pendente' ? tr('Aguardando o envio.', 'Waiting for submission.')
            : tr(`Decidida em ${data(e.decidida_em)} por ${NOME_PAPEL[e.decidida_por ?? ''] ?? e.decidida_por}.`, `Decided on ${data(e.decidida_em)} by ${NOME_PAPEL[e.decidida_por ?? ''] ?? e.decidida_por}.`)}</p>
        {e.motivo && <p className="mt-2 rounded-md bg-superficie-2 p-3 text-[14px]">“{e.motivo}”</p>}
        {perfil.papel === 'vendedor' && e.status === 'ajuste' && <div className="mt-3"><Nota>{tr('Cobre o cliente para reenviar dentro do prazo.', 'Follow up with the customer to resubmit before the deadline.')}</Nota></div>}
      </Cartao>
    )
  }
  if (!e.pode_decidir) {
    return (
      <Cartao rotulo={tr('Decisão', 'Decision')}>
        <CabecalhoCartao titulo={tr('Decisão', 'Decision')} contexto="claims-evidencia" />
        <p className="text-[14px]">{tr('Quem decide', 'Decided by')}: <b>{decisores}</b>{e.status === 'suspeita' && veGeotagEvidencia(perfil.papel)
          ? tr(' (quem aprovou a ação não julga a suspeita dela)', ' (whoever approved the action does not rule on its suspicion)') : ''}.</p>
        <div className="mt-2"><Nota>{perfil.papel === 'vendedor'
          ? tr('Você acompanha a análise e cobra o cliente se for preciso refazer.', 'You track the review and follow up with the customer if a resubmission is needed.')
          : tr('Você vê a análise em modo leitura.', 'You see the review in read-only mode.')}</Nota></div>
      </Cartao>
    )
  }

  const precisaMotivo = escolha === 'ajuste' || escolha === 'recusar'
  const motivoOk = !precisaMotivo || (motivo.trim().length > 0 && motivo.length <= LIMITE)
  const podeAjuste = e.status !== 'suspeita' && e.enviado_por !== 'S' && e.voltas_ajuste < VOLTAS_MAX

  function escolher(d: DecisaoEvidencia) {
    setEscolha(d)
    setConfirmando(false)
    setErro(null)
    if (d === 'recusar' && !motivo) setMotivo(RECUSA[categoria].texto)
  }

  async function gravar() {
    if (!escolha) return
    setErro(null)
    try {
      const r = await decidir.mutateAsync({ id: e.id, decisao: escolha, motivo: precisaMotivo ? motivo.trim() : undefined, categoria: escolha === 'recusar' ? categoria : undefined })
      setFeito(r === 'validada'
        ? tr(`Evidência aceita. ${brlCheio(e.valor)} liberados para a extração da nota de crédito.`, `Proof of execution accepted. ${brlCheio(e.valor)} released for credit note issuance.`)
        : r === 'ajuste' ? tr('Ajuste pedido. O parceiro recebe o motivo e tem 15 dias para reenviar.', 'Changes requested. The partner gets the reason and has 15 days to resubmit.')
          : tr(`Evidência recusada. ${RECUSA[categoria].efeito}`, `Proof of execution rejected. ${RECUSA[categoria].efeito}`))
    } catch (x) {
      setConfirmando(false)
      setErro(mensagemDeErro(x))
    }
  }

  return (
    <Cartao rotulo={tr('Decisão', 'Decision')}>
      <CabecalhoCartao titulo={tr('Sua decisão', 'Your decision')} contexto="claims-evidencia" sub={tr(`Você decide como ${NOME_PAPEL[perfil.papel]}`, `You decide as ${NOME_PAPEL[perfil.papel]}`)} />
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr('Decisão', 'Decision')}>
        <Botao variante={escolha === 'aceitar' ? 'primario' : 'secundario'} icone={<Check aria-hidden className="h-4 w-4" />} aria-pressed={escolha === 'aceitar'} onClick={() => escolher('aceitar')}>{tr('Aceitar', 'Accept')}</Botao>
        <Botao variante={escolha === 'ajuste' ? 'primario' : 'secundario'} icone={<RotateCcw aria-hidden className="h-4 w-4" />} aria-pressed={escolha === 'ajuste'} disabled={!podeAjuste} aria-describedby={!podeAjuste ? idSemAjuste : undefined} onClick={() => escolher('ajuste')}>{tr('Pedir ajuste', 'Request changes')}</Botao>
        <Botao variante={escolha === 'recusar' ? 'primario' : 'perigo'} icone={<X aria-hidden className="h-4 w-4" />} aria-pressed={escolha === 'recusar'} onClick={() => escolher('recusar')}>{tr('Recusar', 'Reject')}</Botao>
      </div>
      {!podeAjuste && (
        <p id={idSemAjuste} className="mt-2 text-[13px] text-tinta-2">{e.status === 'suspeita' ? tr('Suspeita não volta para ajuste: aceite ou recuse.', 'A suspected case cannot go back for changes: accept or reject.')
          : e.enviado_por === 'S' ? tr('Item automático não tem ajuste.', 'Automatic items cannot be sent back for changes.')
            : tr(`Já foram ${VOLTAS_MAX} pedidos de ajuste: aceite ou recuse.`, `${VOLTAS_MAX} change requests already made: accept or reject.`)}</p>
      )}

      {escolha === 'recusar' && (
        <fieldset className="mt-4 flex flex-col gap-2">
          <legend className="mb-1 text-[14px] font-semibold"><Termo contexto="claims-evidencia">{tr('Por que recusar?', 'Why reject?')}</Termo></legend>
          {(Object.keys(RECUSA) as CategoriaRecusa[]).map((c) => (
            <label key={c} className={cx('flex cursor-pointer items-start gap-2 rounded-md p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-linha)]', categoria === c && 'bg-acento-suave shadow-[inset_0_0_0_1px_var(--c-acento-medio)]')}>
              <input type="radio" name="categoria" className="mt-1" checked={categoria === c}
                onChange={() => { setCategoria(c); if (Object.values(RECUSA).some((x) => x.texto === motivo) || !motivo) setMotivo(RECUSA[c].texto) }} />
              <span><b>{RECUSA[c].rotulo}</b><span className="block text-[13px] text-tinta-2">{RECUSA[c].efeito}</span></span>
            </label>
          ))}
        </fieldset>
      )}

      {escolha === 'ajuste' && (
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label={tr('Motivos comuns de ajuste', 'Common reasons for changes')}>
          {MOTIVOS_AJUSTE.map((m) => (
            <button key={m} type="button" aria-pressed={motivo === m} onClick={() => setMotivo(m)} className={cx('rounded-full px-3 py-1 text-left text-[12px] shadow-[inset_0_0_0_1px_var(--c-linha)] hover:bg-superficie-2', motivo === m && 'bg-acento-suave')}>{m.split('.')[0]}</button>
          ))}
        </div>
      )}

      {precisaMotivo && (
        <label className="mt-3 flex flex-col gap-1.5 text-[14px]">
          <span className="font-semibold"><Termo contexto="claims-evidencia">{tr('Motivo para o parceiro', 'Reason for the partner')}</Termo></span>
          <textarea value={motivo} onChange={(x) => setMotivo(x.target.value)} rows={3} maxLength={LIMITE}
            className="rounded-md bg-superficie p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
          <span className="num text-right text-[12px] text-tinta-3">{motivo.length}/{LIMITE} · {tr('o parceiro lê este texto', 'the partner reads this text')}</span>
        </label>
      )}

      {escolha && (
        <div className="mt-4 flex flex-col gap-3 rounded-md bg-superficie-2 p-4">
          <p aria-live="polite" className="text-[14px]">{confirmacao(escolha, e, categoria)}</p>
          {!confirmando ? (
            <Botao variante="primario" disabled={!motivoOk} aria-describedby={!motivoOk ? idFaltaMotivo : undefined} onClick={() => setConfirmando(true)}>{tr('Revisar decisão', 'Review decision')}</Botao>
          ) : (
            <div ref={confirmarRef} className="flex flex-wrap gap-2">
              <Botao variante="primario" carregando={decidir.isPending} onClick={() => void gravar()}>{tr(`Confirmar ${escolha === 'aceitar' ? 'aceite' : escolha === 'ajuste' ? 'pedido de ajuste' : 'recusa'}`, `Confirm ${escolha === 'aceitar' ? 'acceptance' : escolha === 'ajuste' ? 'change request' : 'rejection'}`)}</Botao>
              <Botao variante="fantasma" onClick={() => setConfirmando(false)}>{tr('Voltar', 'Back')}</Botao>
            </div>
          )}
          {!motivoOk && <span id={idFaltaMotivo} className="text-[13px] text-tinta-2">{tr('Escreva o motivo para o parceiro.', 'Write the reason for the partner.')}</span>}
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-md bg-critico-bg p-3 text-[14px] text-critico">{tr(`Não gravamos a decisão: ${erro} O motivo continua aqui; tente de novo.`, `We did not save the decision: ${erro} Your reason is still here; try again.`)}</p>}
    </Cartao>
  )
}
