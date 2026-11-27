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
import { CartaoAlertas, Saudacao } from './blocos'

interface LinhaGerencial { recorte: string; investido: number | null; nc_emitida: number | null }
interface PrebateSaldo { status: string; saldo_devolver: number; valor_devolvido: number; adiantado: number; projecao: number | null }

/** Status do clawback que ainda têm saldo a devolver (aguardando marcação, não devolvido, devolvido em parte). */
const COM_SALDO = ['clawback_aberto', 'nao_devolvido', 'devolvido_parcial']

/** Atalhos do Controller para as telas em que ele decide. */
const ONDE_DECIDIR = [
  { para: '/evidencias', titulo: 'Central de Evidências', texto: 'Fotos repetidas ou tiradas longe da loja retêm o valor da ação até a sua decisão.' },
  { para: '/auditoria/riscos', titulo: 'Auditoria: riscos', texto: 'Casos com sinal de suspeita, valor em risco e o que já está retido.' },
  { para: '/verbas/prebates', titulo: 'Prebates e clawback', texto: 'Adiantado contra ganho; você marca se o saldo foi devolvido.' },
  { para: '/gtn/cascata', titulo: 'Gross-to-Net', texto: 'Da receita bruta à líquida: a verba é redução de receita, não despesa.' },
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
    return <EstadoVazio titulo="Sem dados para o período" texto="O banco local não devolveu notas de crédito e passivo de jan a out 2026." />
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
      <Saudacao subtitulo="Notas de crédito, passivo e vazamentos, jan a out 2026" pergunta="Investido, nota de crédito (NC) emitida e em aberto batem? Onde está o vazamento?" />
      <GradeKpis colunas={4}>
        <KpiCard rotulo="Investido no período" valor={brl(k.investimento)} para="/gtn/cascata"
          comparacao={<Dica texto={explicar('NC emitida', 'financas')}><span>{`${brl(ncEmitida)} já em NC emitida (${pct(k.investimento ? ncEmitida / k.investimento : null)})`}</span></Dica>} />
        <KpiCard rotulo="Passivo de verbas em aberto" valor={brl(k.passivo_aberto)} rodapeTom="atencao" comparacao={`${brl(k.passivo_30d)} vencem em 30 dias`} />
        <KpiCard rotulo="Prebates com saldo a devolver" valor={brl(aDevolver)} para="/verbas/prebates" comparacao={<Dica texto={explicar('Em risco pela projeção', 'financas')}><span>{`mais ${brl(projetado)} em risco pela projeção`}</span></Dica>} />
        <KpiCard rotulo="Base do financeiro" valor={b && b.situacao === 'em_dia' ? 'Em dia' : 'Atrasada'} rodapeTom={!b || b.situacao !== 'em_dia' ? 'critico' : undefined}
          comparacao={b && b.situacao === 'em_dia'
            ? <><StatusBadge tom="ok" icone={Check} contexto="financas">Recebida</StatusBadge><span>lote {b.lote}, corte {data(b.data_corte)}, recebida em {data(b.recebido_em)}</span></>
            : <><StatusBadge tom="critico" icone={Clock} contexto="financas">Não recebida</StatusBadge><span>{b ? `último lote ${b.lote}, corte ${data(b.data_corte)}` : 'nenhum lote no banco'}</span></>} />
      </GradeKpis>
      <section className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Cartao rotulo="Onde você decide">
          <CabecalhoCartao titulo="Onde você decide" sub="A validação aponta; a decisão é do Controller" />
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
