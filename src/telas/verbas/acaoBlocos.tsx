/** Blocos do acompanhamento da ação (6.10), usados na página e no painel lateral de Pendências. */
import { useState } from 'react'
import { Check, FileImage, Receipt, RotateCcw, X } from 'lucide-react'
import {
  BadgePrazo, Botao, ComoCalculamos, LinkAcento, ParRoi, StatusBadge, cx, type Passo,
} from '@/componentes/base'
import { useConsulta, type AcaoLinha } from '@/dados/consulta'
import { supabase, exigir } from '@/lib/supabase'
import { usePerfil } from '@/lib/sessao'
import { CAMINHO, QUEM, STATUS_EVIDENCIA, useDecidir, type Decisao, type DetalheAcao } from '@/dados/acao'
import { brl, brlCentavos, data, dataCurta, inteiroBR, litros, pct } from '@/lib/formato'
import { prazoSla } from '@/lib/datas'
import { NOME_PAPEL, podeAcessar, type Papel } from '@/lib/perfis'
import { useAviso } from '@/shell/aviso'
import { FaixaRoi } from './PrevisaoRoi'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { metricaLegivel, nomeLogica } from '@/lib/logicas'

const TITULO_ETAPA: Record<string, string> = { ...NOME_PAPEL, gerente: 'Gerente Regional' }

/** Acima desta chance de prejuízo prevista, Devolver vira o botão principal do painel (Aprovar continua visível). */
const PREJUIZO_DEVOLVER = 0.9

/**
 * Cenário do Simulador que reproduz a ação: o cenário guarda a ação planejada em alavancas.acoes
 * (cliente, tipo, valor e período); a ligação é a coincidência desses campos, sem inventar vínculo.
 */
function useCenarioDaAcao(a: AcaoLinha) {
  const perfil = usePerfil()
  const pode = podeAcessar(perfil.papel, '/simulador')
  return useConsulta(['cenario-da-acao', a.codigo, perfil.papel], async () => {
    const alvo = { acoes: [{ cliente: a.cliente_codigo, tipo: a.tipo_verba, valor: Number(a.valor), inicio: a.inicio, fim: a.fim }] }
    const linhas = exigir<{ codigo: string; nome: string }[]>(await supabase.from('v_f6_simulador_cenario').select('codigo, nome')
      .is('arquivado_em', null).contains('alavancas', alvo).order('codigo').limit(1))
    return linhas[0] ?? null
  }, pode)
}

/** Link "Ver no Simulador" quando há cenário com esta ação; nada quando não há ou o perfil não abre o Simulador. */
export function LinkSimulador({ acao }: { acao: AcaoLinha }) {
  const q = useCenarioDaAcao(acao)
  const c = q.data
  if (!c) return null
  return <Dica texto={explicar('Ver no Simulador', 'acoes')}><p className="text-[13px] text-tinta-2"><LinkAcento para={`/simulador/${c.codigo}`}>Ver no Simulador</LinkAcento> · cenário {c.codigo}, {c.nome}</p></Dica>
}

const EXTRAIDA_OU_DEPOIS = ['extraida', 'nc_emitida', 'roi_em_apuracao', 'roi_fechado']
const NC_OU_DEPOIS = ['nc_emitida', 'roi_em_apuracao', 'roi_fechado']

/** Co-Op ou Display pago com verba de orçamento (acima do saldo do contrato): vira caminho C, com aprovação. */
export function excecaoContrato(d: DetalheAcao): boolean {
  return ['COOP', 'DISPLAY'].includes(d.acao.tipo_verba) && d.acao.caminho === 'C'
}

/** Etapas da ação na P1: aprovação (caminho C), ID de Operações, extração e nota de crédito. */
export function passosDaAcao(d: DetalheAcao, papelAtual: Papel): Passo[] {
  const a = d.acao
  const passos: Passo[] = [{ titulo: 'Criada', detalhe: `${a.criada_por}, ${dataCurta(a.criada_em)}`, estado: 'feito' }]
  if (a.caminho === 'A') passos.push({ titulo: 'Apuração', detalhe: 'Campanha já aprovada; sem aprovação de pagamento', estado: 'feito' })
  if (a.caminho === 'B' && d.etapas.length === 0) {
    passos.push({ titulo: 'Saldo do contrato', detalhe: 'Sem aprovação de pagamento', estado: a.status === 'rascunho' ? 'futuro' : 'feito' })
  }
  let anterior = 'a criação'
  d.etapas.forEach((e) => {
    const titulo = TITULO_ETAPA[e.papel] ?? e.papel
    if (e.status === 'aprovado') {
      passos.push({ titulo, detalhe: e.papel === 'automatica' ? 'Dentro da alçada' : `Aprovado ${dataCurta(e.decidido_em)}`, estado: 'feito' })
    } else if (e.status === 'pendente') {
      passos.push({ titulo, detalhe: e.papel === papelAtual ? 'Você' : 'Na fila', estado: 'atual', selo: <BadgePrazo {...prazoSla(e.prazo)} /> })
    } else if (e.status === 'devolvido' || e.status === 'reprovado') {
      passos.push({ titulo, detalhe: `${e.status === 'devolvido' ? 'Devolveu' : 'Reprovou'} ${dataCurta(e.decidido_em)}`, estado: 'recusado' })
    } else {
      passos.push({ titulo, detalhe: `Aguarda ${anterior}`, estado: 'futuro' })
    }
    anterior = titulo === 'Diretoria' ? 'a Diretoria' : `o ${titulo}`
  })
  const aprovada = !['rascunho', 'em_aprovacao', 'reprovada', 'cancelada'].includes(a.status)
  if (a.caminho === 'C') {
    passos.push({
      titulo: 'ID de Operações', estado: a.id_operacoes ? 'feito' : aprovada ? 'atual' : 'futuro',
      detalhe: a.id_operacoes ?? (aprovada ? 'Aguardando provisão' : 'Depois da aprovação'),
    })
  }
  const extraida = EXTRAIDA_OU_DEPOIS.includes(a.status)
  const ultima = d.extracoes[d.extracoes.length - 1]
  passos.push({
    titulo: 'Extraída', estado: extraida ? 'feito' : a.status === 'liberada' ? 'atual' : 'futuro',
    detalhe: extraida ? (ultima ? `${ultima.extracao}, corte ${dataCurta(ultima.data_corte)}` : 'Na extração semanal')
      : a.status === 'liberada' ? 'Entra na próxima extração' : 'Depois da evidência validada',
  })
  const nc = NC_OU_DEPOIS.includes(a.status)
  passos.push({
    titulo: 'NC emitida', estado: nc ? 'feito' : a.status === 'extraida' ? 'atual' : 'futuro',
    detalhe: nc ? `${a.nc_numero ?? 'NC'}${a.nc_emissao ? `, ${dataCurta(a.nc_emissao)}` : ''}` : a.status === 'extraida' ? 'Operações emite a NC' : 'Operações, no ERP',
  })
  return passos
}

export function BlocoEvidencias({ d }: { d: DetalheAcao }) {
  const validadas = d.evidencias.filter((e) => e.status === 'validada').length
  if (d.evidencias.length === 0) return <p className="text-[13px] text-tinta-2">O checklist do tipo é criado quando a ação é enviada para aprovação.</p>
  return (
    <div>
      <Dica texto={explicar('Contagem de evidências', 'acoes')}><p className="mb-3 text-[13px] text-tinta-3">{validadas} de {d.evidencias.length} {d.evidencias.length === 1 ? 'validada' : 'validadas'} · análise feita dentro da ação</p></Dica>
      <ul className="flex flex-col">
        {d.evidencias.map((e) => {
          const st = STATUS_EVIDENCIA[e.status] ?? { rotulo: e.status, tom: 'neutro' as const }
          const Icone = /nota|contrato|pedido|arquivo/i.test(e.item) ? Receipt : FileImage
          const gemeas = d.gemeas[e.id] ?? []
          return (
            <li key={e.id} className="border-t border-linha py-4 first:border-t-0 first:pt-0">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 flex-none place-items-center rounded-md bg-superficie-2 text-tinta-2"><Icone aria-hidden className="h-[18px] w-[18px]" /></span>
                <div className="min-w-0 flex-1">
                  <b className="block font-semibold">{e.item}</b>
                  <Dica texto={explicar('Responsável e conformidade', 'acoes')}><small className="text-[13px] text-tinta-2">Responsável: {QUEM[e.enviado_por]}{e.enviada_em ? ` · enviada ${dataCurta(e.enviada_em)}` : ''}{e.nota_conformidade !== null ? ` · conformidade ${e.nota_conformidade}/100` : ''}</small></Dica>
                </div>
                <StatusBadge tom={st.tom} contexto="acoes-evidencia">{st.rotulo}</StatusBadge>
              </div>
              {e.status === 'suspeita' && (
                <Dica texto={explicar('Foto repetida', 'acoes')}><div className="mt-3 rounded-md bg-critico-bg p-3 text-[13px] leading-relaxed">
                  <b className="text-critico">Foto repetida.</b> A mesma imagem foi enviada em {gemeas.map((g) => `${g.codigo} (${g.cliente})`).join(', ') || 'outra ação'}
                  {e.cidade_foto ? `; a geotag das duas fotos aponta ${e.cidade_foto}` : ''}. Nota de conformidade <b className="num">{e.nota_conformidade}/100</b>; <b className="num">{brl(e.valor_retido)}</b> retidos até a decisão.
                </div></Dica>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function BlocoRoi({ d }: { d: DetalheAcao }) {
  const real = d.rois.find((r) => r.tipo === 'realizado')
  const prev = d.rois.find((r) => r.tipo === 'previsto')
  const r = real ?? prev
  if (!real && d.previsao) return <FaixaRoi p={d.previsao} rodape={<LinkSimulador acao={d.acao} />} />
  // só a ação no saldo do contrato (caminho B) pode ser institucional; as demais sem linha seguem com o texto da lógica
  if (!r && d.acao.logica === 'L1' && !d.acao.familia_alvo && d.acao.caminho === 'B') {
    return <Dica texto={explicar('Institucional sem ROI', 'acoes')}><p className="text-[14px] text-tinta-2">Ação institucional, para a loja toda: não tem ROI previsto por linha. Vale pela evidência com data.</p></Dica>
  }
  if (!r) {
    return <Dica texto={explicar('Métrica da lógica', 'acoes')}><p className="text-[14px] text-tinta-2">{d.acao.metrica_prevista ? <>Métrica prevista ({nomeLogica(d.acao.logica)}): <b className="text-tinta">{metricaLegivel(d.acao.metrica_prevista)}</b>.</> : `Medida por ${nomeLogica(d.acao.logica)}: esta ação não tem ROI incremental.`}</p></Dica>
  }
  const prevista = d.previsao
  return (
    <div className="flex flex-col gap-4">
      {real && prevista && (
        <Dica texto={explicar('Previsto na criação', 'acoes')}><p className="text-[13px] text-tinta-2">Na criação, o previsto era {pct(prevista.p50, 0, true)} (faixa {pct(prevista.p10, 0, true)} a {pct(prevista.p90, 0, true)}, chance de prejuízo {pct(prevista.prob_negativo, 0)}).</p></Dica>
      )}
      {real && <Dica texto={explicar('ROI realizado', 'acoes')}><p className="text-[13px] font-medium text-tinta-2">ROI realizado, fechado em {dataCurta(real.fechado_em)}</p></Dica>}
      <ParRoi ingenuo={pct(r.roi_ingenuo, 0, true)} liquido={pct(r.roi_liquido, 0, true)} grande />
      <Dica texto={explicar('Nota do líquido', 'acoes')}><p className="text-[13px] text-tinta-2">O líquido desconta antecipação de compra e canibalização{real ? ' e usa clientes pareados quando há controle' : ''}.</p></Dica>
      <ComoCalculamos>
        {r.baseline_l !== null && <Dica texto={explicar('Baseline e real', 'acoes')}><p>Baseline (3 meses sem ação, ajustados pela sazonalidade) {litros(r.baseline_l)}; real {litros(r.real_l)}</p></Dica>}
        <Dica texto={explicar('Incremental bruto', 'acoes')}><p>Incremental bruto (IB) {litros(r.ib_l)}</p></Dica>
        <Dica texto={explicar('Antecipação e canibalização', 'acoes')}><p>− Antecipação de compra nos 2 meses seguintes (PF) {litros(r.pf_l)} · − Canibalização (CN) {litros(r.cn_l)}{Number(r.ajuste_did_l) ? ` · ajuste por controle ${litros(r.ajuste_did_l)}` : ''}</p></Dica>
        <Dica texto={explicar('Incremental líquido', 'acoes')}><p>= Incremental líquido (IL) {litros(r.il_l)}</p></Dica>
        <Dica texto={explicar('Margem e custo', 'acoes')}><p>Margem de contribuição {brlCentavos(r.mc_litro)}/L · custo da verba {brl(r.custo)}</p></Dica>
        <Dica texto={explicar('Conta do ingênuo', 'acoes')}><p>Ingênuo = ({inteiroBR(r.ib_l)} × {brlCentavos(r.mc_litro).replace('R$ ', '')} − {inteiroBR(r.custo)}) ÷ {inteiroBR(r.custo)} = {pct(r.roi_ingenuo, 0, true)}</p></Dica>
        <Dica texto={explicar('Conta do líquido', 'acoes')}><p>Líquido = ({inteiroBR(r.il_l)} × {brlCentavos(r.mc_litro).replace('R$ ', '')} − {inteiroBR(r.custo)}) ÷ {inteiroBR(r.custo)} = {pct(r.roi_liquido, 0, true)}</p></Dica>
        {!real && <Dica texto={explicar('Quando fecha', 'acoes')}><p>O ROI pós-evento fecha quando os 2 meses seguintes ao fim da ação estiverem fechados (janela de antecipação de compra).</p></Dica>}
      </ComoCalculamos>
    </div>
  )
}

/** Saída da ação (P1): ID de Operações, extração semanal e a nota de crédito que volta de Operações. */
export function BlocoSaida({ d }: { d: DetalheAcao }) {
  const a = d.acao
  const nc = d.notas.find((n) => n.situacao === 'emitida')
  const recusadas = d.notas.filter((n) => n.situacao === 'recusada')
  const ex = d.extracoes[d.extracoes.length - 1]
  const travado = d.evidencias.some((e) => e.status !== 'validada' && e.enviado_por !== 'S')
  const caminho = a.caminho ? CAMINHO[a.caminho] : null
  const textoNc = nc ? `${nc.numero} · ${brl(nc.valor)} · ${data(nc.emissao)}` : a.nc_numero ? `${a.nc_numero}${a.nc_emissao ? ` · ${data(a.nc_emissao)}` : ''}` : null
  const situacao = textoNc ? 'A saída da ação é sempre a nota de crédito; a liquidação é financeira, fora do portal.'
    : a.caminho === 'C' && !a.id_operacoes ? 'Aguardando provisão: Operações cria o agreement no ERP e informa o ID antes da extração.'
      : travado ? 'A ação só entra na extração depois de todas as evidências validadas. A verba só sai contra entrega.'
        : a.status === 'extraida' ? 'Extraída: Operações emite a NC e devolve o número pelo arquivo de retorno.'
          : 'Entra na próxima extração semanal para Operações emitir a NC.'
  return (
    <div className="flex flex-col gap-3 text-[14px]">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <div><dt className="text-[12px] text-tinta-2"><Termo contexto="acoes">ID de Operações (agreement)</Termo></dt><dd className="num font-semibold">{a.id_operacoes ?? <span className="font-normal text-tinta-2">ainda não informado</span>}</dd></div>
        <div><dt className="text-[12px] text-tinta-2"><Termo contexto="acoes">Extração</Termo></dt><dd className="num font-semibold">{ex ? `${ex.extracao} · corte ${data(ex.data_corte)}` : <span className="font-normal text-tinta-2">ainda não extraída</span>}</dd></div>
        <div><dt className="text-[12px] text-tinta-2"><Termo contexto="acoes">Nota de crédito</Termo></dt><dd className="num font-semibold">{textoNc ?? <span className="font-normal text-tinta-2">aguardando</span>}</dd></div>
      </dl>
      {recusadas.length > 0 && (
        <Dica texto={explicar('NC recusada', 'acoes')}><p className="text-[13px] text-critico">{recusadas.length === 1 ? 'Uma NC foi recusada' : `${recusadas.length} NCs foram recusadas`} por Operações{recusadas[0].motivo ? `: “${recusadas[0].motivo}”` : ''}. A ação volta para a próxima extração.</p></Dica>
      )}
      <Dica texto={explicar('Situação da saída', 'acoes')}><p className="text-[13px] text-tinta-2">{situacao}</p></Dica>
      {caminho && <Dica texto={explicar(`Caminho ${a.caminho}`, 'acoes')}><p className="text-[12px] text-tinta-3"><b className="font-semibold text-tinta-2">{caminho.rotulo}.</b> {caminho.texto}</p></Dica>}
      {excecaoContrato(d) && (
        <Dica texto={explicar('Exceção do caminho B', 'acoes')}><p className="rounded-md bg-atencao-bg p-3 text-[13px]"><b>Exceção do caminho B.</b> Co-Op e Display usam o saldo do contrato sem aprovação de pagamento; esta ação passa do saldo do contrato e usa verba de orçamento, por isso segue a aprovação por ação e a fila "Aguardando provisão".</p></Dica>
      )}
    </div>
  )
}

type DecisaoProps = { d: DetalheAcao; papel: Papel; aoDecidir?: (novo: string) => void; compacta?: boolean }

/** Aprovar, Devolver ou Reprovar: botões só para quem está na etapa atual; motivo obrigatório nos dois últimos. */
export function PainelDecisao({ d, papel, aoDecidir, compacta }: DecisaoProps) {
  const avisar = useAviso()
  const decidir = useDecidir()
  const [modo, setModo] = useState<Decisao | null>(null)
  const [motivo, setMotivo] = useState('')
  const etapa = d.etapas.find((e) => e.status === 'pendente')
  // previsão com prejuízo quase certo: o caminho sugerido é devolver para ajuste, não aprovar
  const devolverPrimeiro = d.previsao?.prob_negativo != null && Number(d.previsao.prob_negativo) >= PREJUIZO_DEVOLVER
  if (!etapa || etapa.papel !== papel) {
    return etapa ? <Dica texto={explicar('Etapa atual', 'acoes')}><p className="text-[13px] text-tinta-2">Etapa atual: <b>{TITULO_ETAPA[etapa.papel]}</b>. Só quem está nesta etapa decide.</p></Dica> : null
  }

  async function confirmar(decisao: Decisao) {
    if (decisao !== 'aprovar' && motivo.trim().length < 5) {
      avisar('Escreva o motivo (pelo menos 5 caracteres) para devolver ou reprovar.', { tom: 'erro' })
      return
    }
    try {
      const novo = await decidir.mutateAsync({ codigo: d.acao.codigo, decisao, motivo: decisao === 'aprovar' ? undefined : motivo.trim() })
      const texto = decisao === 'aprovar'
        ? novo === 'aprovada' ? `${d.acao.codigo} aprovada. Segue para Operações informar o ID; a NC só sai depois da evidência validada.` : `${d.acao.codigo} aprovada; seguiu para a próxima etapa.`
        : decisao === 'devolver' ? `${d.acao.codigo} devolvida para ajuste; a reserva de saldo foi mantida.` : `${d.acao.codigo} reprovada; o saldo voltou para a carteira.`
      avisar(texto)
      setModo(null)
      setMotivo('')
      aoDecidir?.(novo)
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Não foi possível registrar a decisão.', { tom: 'erro' })
    }
  }

  return (
    <div className={cx('flex flex-col gap-3', compacta && 'w-full')}>
      {modo && modo !== 'aprovar' && (
        <label className="flex flex-col gap-1 text-[13px] font-medium">
          <Termo dica={explicar('Motivo', 'acoes')}>Motivo (obrigatório para {modo === 'devolver' ? 'devolver' : 'reprovar'})</Termo>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus
            className="rounded-md bg-superficie p-3 text-[14px] font-normal shadow-[inset_0_0_0_1px_var(--c-borda-campo)] outline-none focus:shadow-[inset_0_0_0_2px_var(--c-acento)]"
            placeholder={modo === 'devolver' ? 'Ex.: falta a nota da mídia com o valor da veiculação' : 'Ex.: ROI líquido previsto abaixo do mínimo'} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {modo && modo !== 'aprovar' ? (
          <>
            <Botao variante={modo === 'reprovar' ? 'perigo' : 'primario'} grande carregando={decidir.isPending} onClick={() => void confirmar(modo)}>
              Confirmar {modo === 'devolver' ? 'devolução' : 'reprovação'}
            </Botao>
            <Botao grande onClick={() => { setModo(null); setMotivo('') }}>Cancelar</Botao>
          </>
        ) : (
          <>
            {devolverPrimeiro ? (
              <>
                <Botao variante="primario" grande icone={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => setModo('devolver')}>Devolver</Botao>
                <Botao grande carregando={decidir.isPending} icone={<Check aria-hidden className="h-4 w-4" />} onClick={() => void confirmar('aprovar')}>Aprovar</Botao>
              </>
            ) : (
              <>
                <Botao variante="primario" grande carregando={decidir.isPending} icone={<Check aria-hidden className="h-4 w-4" />} onClick={() => void confirmar('aprovar')}>Aprovar</Botao>
                <Botao grande icone={<RotateCcw aria-hidden className="h-4 w-4" />} onClick={() => setModo('devolver')}>Devolver</Botao>
              </>
            )}
            <Botao grande variante="perigo" icone={<X aria-hidden className="h-4 w-4" />} onClick={() => setModo('reprovar')}>Reprovar</Botao>
          </>
        )}
      </div>
    </div>
  )
}
