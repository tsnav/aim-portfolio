/**
 * Início de Finanças (Controller), versão de portfólio: "Investido, NC emitida e em aberto batem? Onde está o vazamento?".
 * Aponta só para as telas mantidas no tour: Evidências, Prebates, Auditoria e Cascata do Gross-to-Net.
 */
import { Check, Clock } from 'lucide-react'
import { CabecalhoCartao, Cartao, Carregando, Erro, EstadoVazio, GradeKpis, KpiCard, LinkAcento, StatusBadge } from '@/componentes/base'
import { Dica } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { rpc, useConsulta, useKpisDiretoria } from '@/dados/consulta'
import { baseFinanceiro, useAlertas } from '@/dados/alertas'
import { supabase, exigir } from '@/lib/supabase'
import { brl, data, pct } from '@/lib/formato'
import { PERIODO_FIM, PERIODO_INICIO } from '@/lib/datas'
import { tr } from '@/lib/idioma'
import { CartaoAlertas, Saudacao } from './blocos'

interface LinhaGerencial { recorte: string; investido: number | null; nc_emitida: number | null }
interface PrebateSaldo { status: string; saldo_devolver: number; valor_devolvido: number; adiantado: number; projecao: number | null }

/** Status do clawback que ainda têm saldo a devolver (aguardando marcação, não devolvido, devolvido em parte). */
const COM_SALDO = ['clawback_aberto', 'nao_devolvido', 'devolvido_parcial']

/** Atalhos do Controller para as telas em que ele decide. */
const ONDE_DECIDIR = [
  { para: '/evidencias', titulo: tr('Central de Evidências', 'Evidence Center'), texto: tr('Fotos repetidas ou tiradas longe da loja retêm o valor da ação até a sua decisão.', 'Duplicate photos or photos taken far from the store put the action amount on hold until you decide.') },
  { para: '/auditoria/riscos', titulo: tr('Auditoria: riscos', 'Audit: risks'), texto: tr('Casos com sinal de suspeita, valor em risco e o que já está retido.', 'Cases flagged as suspicious, amount at risk and what is already on hold.') },
  { para: '/verbas/prebates', titulo: tr('Prebates e clawback', 'Prebates & clawback'), texto: tr('Adiantado contra ganho; você marca se o saldo foi devolvido.', 'Advance paid vs. earned; you record the repayment status.') },
  { para: '/gtn/cascata', titulo: 'Gross-to-Net', texto: tr('Da receita bruta à líquida: a verba é redução de receita, não despesa.', 'From gross to net revenue: trade spend is a revenue reduction, not an expense.') },
]

export default function InicioFinancas() {
  const kpis = useKpisDiretoria()
  const alertas = useAlertas()
  const gerencial = useConsulta(['gerencial'], () => rpc<LinhaGerencial>('fn_f4_visao_gerencial', { p_inicio: PERIODO_INICIO, p_fim: PERIODO_FIM }))
  const prebates = useConsulta(['prebates-saldo'], async () => exigir<PrebateSaldo[]>(await supabase.from('v_f4_prebate')
    .select('status, saldo_devolver, valor_devolvido, adiantado, projecao')))
  const base = useConsulta(['p1-base-financeiro'], baseFinanceiro)

  const consultas = [kpis, gerencial, prebates, base]
  const erro = consultas.map((q) => q.error).find(Boolean)
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (consultas.some((q) => q.isLoading)) return <Carregando />
  if (!kpis.data || !gerencial.data || !prebates.data) {
    return <EstadoVazio titulo={tr('Sem dados para o período', 'No data for the period')} texto={tr('O banco local não devolveu notas de crédito e passivo de jan a out 2026.', 'The local database returned no credit notes or liability for Jan to Oct 2026.')} />
  }

  const k = kpis.data
  const ncEmitida = gerencial.data.filter((l) => l.recorte === 'grupo').reduce((s, l) => s + Number(l.nc_emitida ?? 0), 0)
  const aDevolver = prebates.data.filter((p) => COM_SALDO.includes(p.status))
    .reduce((s, p) => s + Number(p.saldo_devolver) - Number(p.valor_devolvido), 0)
  const projetado = prebates.data.filter((p) => p.status === 'ativo' && (p.projecao ?? 1) < 1)
    .reduce((s, p) => s + Number(p.adiantado) * (1 - Number(p.projecao)), 0)
  const b = base.data

  return (
    <>
      <Saudacao subtitulo={tr('Notas de crédito, passivo e vazamentos, jan a out 2026', 'Credit notes, liability and leakage, Jan to Oct 2026')}
        pergunta={tr('Investido, nota de crédito (NC) emitida e em aberto batem? Onde está o vazamento?', 'Do the amounts invested, issued as credit notes and still open reconcile? Where is the leakage?')} />
      <GradeKpis colunas={4}>
        <KpiCard rotulo={tr('Investido no período', 'Invested in the period')} dica={explicar('Investido no período')} valor={brl(k.investimento)} para="/gtn/cascata"
          comparacao={<Dica texto={explicar('NC emitida', 'financas')}><span>{tr(`${brl(ncEmitida)} já em NC emitida (${pct(k.investimento ? ncEmitida / k.investimento : null)})`, `${brl(ncEmitida)} already issued as credit notes (${pct(k.investimento ? ncEmitida / k.investimento : null)})`)}</span></Dica>} />
        <KpiCard rotulo={tr('Passivo de verbas em aberto', 'Open allowance liability')} dica={explicar('Passivo de verbas em aberto')} valor={brl(k.passivo_aberto)} rodapeTom="atencao"
          comparacao={tr(`${brl(k.passivo_30d)} vencem em 30 dias`, `${brl(k.passivo_30d)} expire within 30 days`)} />
        <KpiCard rotulo={tr('Prebates com saldo a devolver', 'Prebates with balance to recover')} dica={explicar('Prebates com saldo a devolver')} valor={brl(aDevolver)} para="/verbas/prebates" comparacao={<Dica texto={explicar('Em risco pela projeção', 'financas')}><span>{tr(`mais ${brl(projetado)} em risco pela projeção`, `plus ${brl(projetado)} projected to be at risk`)}</span></Dica>} />
        <KpiCard rotulo={tr('Base do financeiro', 'Finance data feed')} dica={explicar('Base do financeiro')} valor={b && b.situacao === 'em_dia' ? tr('Em dia', 'Up to date') : tr('Atrasada', 'Late')} rodapeTom={!b || b.situacao !== 'em_dia' ? 'critico' : undefined}
          comparacao={b && b.situacao === 'em_dia'
            ? <><StatusBadge tom="ok" icone={Check} contexto="financas" dica={explicar('Recebida', 'financas')}>{tr('Recebida', 'Received')}</StatusBadge><span>{tr(`lote ${b.lote}, corte ${data(b.data_corte)}, recebida em ${data(b.recebido_em)}`, `batch ${b.lote}, cutoff ${data(b.data_corte)}, received ${data(b.recebido_em)}`)}</span></>
            : <><StatusBadge tom="critico" icone={Clock} contexto="financas" dica={explicar('Não recebida', 'financas')}>{tr('Não recebida', 'Not received')}</StatusBadge><span>{b ? tr(`último lote ${b.lote}, corte ${data(b.data_corte)}`, `last batch ${b.lote}, cutoff ${data(b.data_corte)}`) : tr('nenhum lote no banco', 'no batch in the database')}</span></>} />
      </GradeKpis>
      <section className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Cartao rotulo={tr('Onde você decide', 'Where you decide')}>
          <CabecalhoCartao titulo={tr('Onde você decide', 'Where you decide')} sub={tr('A validação aponta; a decisão é do Controller', 'Validation flags it; the Controller decides')} />
          <ul className="flex flex-col gap-4">
            {ONDE_DECIDIR.map((i) => (
              <li key={i.para}>
                <LinkAcento para={i.para}>{i.titulo}</LinkAcento>
                <p className="mt-0.5 text-[13px] text-tinta-2">{i.texto}</p>
              </li>
            ))}
          </ul>
        </Cartao>
        <CartaoAlertas alertas={alertas.data} carregando={alertas.isLoading} erro={alertas.error as Error | null} />
      </section>
    </>
  )
}
