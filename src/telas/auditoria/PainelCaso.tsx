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
    <Cartao rotulo="Decisão">
      <p ref={ref} tabIndex={-1} role="status" aria-live="polite" className="flex items-start gap-2 text-[15px] outline-none">
        <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 flex-none text-ok" />{texto}
      </p>
    </Cartao>
  )
}

function ResumoDecisao({ decisao, forma, valor, motivo }: { decisao: Decisao; forma: FormaRecuperacao | null; valor: number | null; motivo: string | null }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[14px]">
      <dt className="text-tinta-2"><Termo contexto="auditoria-decisao">Decisão</Termo></dt><dd><b>{DECISAO[decisao].rotulo}</b></dd>
      {decisao === 'confirmar_recuperar' && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">Forma</Termo></dt><dd>{forma ? FORMA[forma] : 'n/d'}</dd></>}
      {decisao === 'confirmar_recuperar' && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">Valor</Termo></dt><dd className="num">{brlCheio(valor)}</dd></>}
      {motivo && <><dt className="text-tinta-2"><Termo contexto="auditoria-decisao">Motivo</Termo></dt><dd>“{motivo}”</dd></>}
    </dl>
  )
}

/** Caso já decidido: o que foi feito, por quem e quando. */
function Decidido({ a }: { a: AnomaliaLinha }) {
  const valor = Number(a.valor_recuperado) + Number(a.valor_evitado)
  return (
    <Cartao rotulo="Decisão">
      <CabecalhoCartao titulo="Decisão" contexto="auditoria" />
      <p className="mb-3 text-[14px]"><StatusBadge tom={STATUS[a.status].tom} contexto="auditoria">{STATUS[a.status].rotulo}</StatusBadge>{' '}
        em {data(a.decidida_em)} por {a.decidida_por ?? 'n/d'}{a.decidida_papel ? ` (${NOME_PAPEL[a.decidida_papel] ?? a.decidida_papel})` : ''}</p>
      {a.decisao ? <ResumoDecisao decisao={a.decisao} forma={a.forma_recuperacao} valor={valor} motivo={a.motivo} /> : null}
      {a.confirmacao_status === 'confirmada' && <div className="mt-3"><Nota>Confirmada pela Diretoria ({a.respondida_por}) em {dataDoInstante(a.respondida_em)}.</Nota></div>}
      {Number(a.valor_evitado) > 0 && <div className="mt-2"><Nota>{brlCheio(a.valor_evitado)} retidos antes da nota de crédito (valor evitado).</Nota></div>}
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
      aoConcluir(r === 'devolvida' ? 'Decisão devolvida ao Controller, com o seu motivo.' : `Decisão confirmada. Caso ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decidido'}.`)
    } catch (x) {
      setErro(mensagemDeErro(x))
    }
  }

  return (
    <Cartao rotulo="Decisão">
      <CabecalhoCartao titulo={ehDiretoria ? 'Confirme a decisão do Controller' : 'Aguardando a Diretoria'} contexto="auditoria"
        sub={`O Controller validou o item original; ${a.proposta_por ?? 'o Controller'} decidiu em ${dataDoInstante(a.proposta_em)}`} />
      {a.proposta_decisao && <ResumoDecisao decisao={a.proposta_decisao} forma={a.proposta_forma} valor={a.proposta_valor} motivo={a.proposta_motivo} />}
      {!ehDiretoria && <div className="mt-3"><Nota>Quem confirma: Diretoria.</Nota></div>}
      {ehDiretoria && (
        <div className="mt-4 flex flex-col gap-3">
          {!devolvendo ? (
            <div className="flex flex-wrap gap-2">
              <Botao variante="primario" icone={<Check aria-hidden className="h-4 w-4" />} carregando={confirmar.isPending} onClick={() => void responder(true)}>
                {a.proposta_decisao ? `Confirmar a decisão: ${DECISAO[a.proposta_decisao].rotulo}` : 'Confirmar a decisão'}
              </Botao>
              <Botao variante="secundario" icone={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => setDevolvendo(true)}>Devolver ao Controller</Botao>
            </div>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-[14px]">
                <span className="font-semibold">Por que a decisão volta?</span>
                <textarea id={idMotivo} value={motivo} onChange={(x) => setMotivo(x.target.value)} rows={3} maxLength={LIMITE}
                  className="rounded-md bg-superficie p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
                <span className="num text-right text-[12px] text-tinta-3">{motivo.length}/{LIMITE}</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Botao variante="primario" disabled={!motivo.trim()} carregando={confirmar.isPending} onClick={() => void responder(false)}>Devolver com este motivo</Botao>
                <Botao variante="fantasma" onClick={() => setDevolvendo(false)}>Voltar</Botao>
              </div>
            </>
          )}
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-md bg-critico-bg p-3 text-[14px] text-critico">Não gravamos a resposta: {erro}</p>}
    </Cartao>
  )
}

/** Valor no formato brasileiro para o campo: 12000.5 → "12.000,50". */
function valorParaCampo(v: number): string {
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(v)
}

/** Lê o campo com vírgula decimal e ponto só como milhar: "12.000,50" → 12000.5; vazio ou inválido → NaN. */
function valorDoCampo(texto: string): number {
  const t = texto.trim()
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
  const falta = !motivoOk ? 'Escreva o motivo da decisão.' : !valorOk ? `Informe um valor entre R$ 1 e ${brlCheio(a.valor_em_risco)}.` : null

  async function gravar() {
    if (!escolha) return
    setErro(null)
    try {
      const r = await decidir.mutateAsync({ codigo: a.codigo, decisao: escolha, motivo: motivo.trim(),
        forma: escolha === 'confirmar_recuperar' ? forma : undefined, valor: escolha === 'confirmar_recuperar' ? valorNum : undefined })
      aoConcluir(r === 'aguardando_diretoria' ? 'Decisão registrada e enviada à Diretoria para confirmação.'
        : `Caso ${STATUS[r as keyof typeof STATUS]?.rotulo.toLowerCase() ?? 'decidido'}. A decisão entrou na trilha de auditoria.`)
    } catch (x) {
      setConfirmando(false)
      setErro(mensagemDeErro(x))
    }
  }

  return (
    <Cartao rotulo="Decisão">
      <CabecalhoCartao titulo="Sua decisão" contexto="auditoria" sub="Você decide como Controller" />
      {a.confirmacao_status === 'devolvida' && (
        <p className="mb-3 rounded-md bg-atencao-bg p-3 text-[14px]">A Diretoria ({a.respondida_por}) devolveu a decisão anterior: “{a.resposta_motivo}”</p>
      )}
      <div className="flex flex-col gap-2" role="group" aria-label="Decisão">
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
            <span className="font-semibold"><Termo contexto="auditoria">Forma de recuperação</Termo></span>
            <select value={forma} onChange={(e) => setForma(e.target.value as FormaRecuperacao)}
              className="h-9 rounded-sm bg-superficie px-2 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]">
              {(Object.keys(FORMA) as FormaRecuperacao[]).map((x) => <option key={x} value={x}>{FORMA[x]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[14px]">
            <span className="font-semibold"><Termo contexto="auditoria">Valor a recuperar (R$)</Termo></span>
            <input type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ''))} aria-invalid={!valorOk}
              className="num h-9 rounded-sm bg-superficie px-2 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)]" />
          </label>
        </div>
      )}

      {escolha && (
        <label className="mt-3 flex flex-col gap-1.5 text-[14px]">
          <span className="font-semibold"><Termo contexto="auditoria">Motivo</Termo></span>
          <textarea value={motivo} onChange={(x) => setMotivo(x.target.value)} rows={3} maxLength={LIMITE}
            className="rounded-md bg-superficie p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]" />
          <span className="num text-right text-[12px] text-tinta-3">{motivo.length}/{LIMITE} · entra na trilha de auditoria</span>
        </label>
      )}

      {escolha && (
        <div className="mt-4 flex flex-col gap-3 rounded-md bg-superficie-2 p-4">
          <p aria-live="polite" className="text-[14px]">
            {escolha === 'confirmar_recuperar' ? `${DECISAO[escolha].rotulo}: ${brlCheio(valorNum || 0)} por ${`${FORMA[forma].charAt(0).toLowerCase()}${FORMA[forma].slice(1)}`}.` : DECISAO[escolha].efeito}
            {a.exige_diretoria && ' Como o Controller validou o item original, a decisão só vale depois da confirmação da Diretoria.'}
          </p>
          {!confirmando ? (
            <Botao variante="primario" disabled={Boolean(falta)} aria-describedby={falta ? idFalta : undefined} onClick={() => setConfirmando(true)}>Continuar</Botao>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Botao variante="primario" carregando={decidir.isPending} onClick={() => void gravar()}>{a.exige_diretoria ? 'Enviar à Diretoria' : 'Gravar decisão'}</Botao>
              <Botao variante="fantasma" onClick={() => setConfirmando(false)}>Voltar</Botao>
            </div>
          )}
          {falta && <span id={idFalta} className="text-[13px] text-tinta-2">{falta}</span>}
        </div>
      )}
      {erro && <p role="alert" className="mt-3 rounded-md bg-critico-bg p-3 text-[14px] text-critico">Não gravamos a decisão: {erro} O motivo continua aqui; tente de novo.</p>}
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
    <Cartao rotulo="Decisão">
      <CabecalhoCartao titulo="Aguardando Controller" contexto="auditoria" />
      <p className="text-[14px]">Quem decide: <b>Controller</b>{a.exige_diretoria ? ', com confirmação da Diretoria (o Controller validou o item original)' : ''}.</p>
      <div className="mt-2"><Nota>Você vê o caso em modo leitura.</Nota></div>
    </Cartao>
  )
}
