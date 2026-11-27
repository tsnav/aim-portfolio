/** Início da Diretoria: "O trade spend gera resultado e onde está o risco?". */
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Clock } from 'lucide-react'
import {
  CabecalhoCartao, Cartao, Carregando, ComoCalculamos, Erro, EstadoVazio, KpiCard, LinkAcento, StatusBadge, cx,
} from '@/componentes/base'
import { Cascata, type EtapaCascata } from '@/componentes/Cascata'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import {
  useCascata, useKpisDiretoria, usePendencias, usePerformanceGrupos, useSituacaoCampanha,
} from '@/dados/consulta'
import { useAlertas } from '@/dados/alertas'
import { CAMPANHA_ATIVA } from '@/lib/datas'
import { brl, brlCentavos, milhoes, pct } from '@/lib/formato'
import { CartaoAlertas, Saudacao, TabelaAguardando } from './blocos'

const META_TRADE_RL = 0.11
const META_CUSTO_LITRO = 2.5
/** Cartões mais justos que o padrão (p-6) para a tela caber em 1440x900 sem rolagem (ficha 6.2). */
const CARTAO_JUSTO = '!px-5 !py-4'
/** Métrica de grupo em duas colunas (texto à esquerda, número à direita) para a faixa de performance ficar baixa. */
const METRICA_GRUPO = 'group grid grid-cols-[1fr_auto] content-start items-baseline gap-x-3 gap-y-1 text-left'

export default function InicioDiretoria() {
  const navegar = useNavigate()
  const kpis = useKpisDiretoria()
  const cascata = useCascata()
  const grupos = usePerformanceGrupos()
  const campanha = useSituacaoCampanha(CAMPANHA_ATIVA)
  const alertas = useAlertas()
  const pend = usePendencias('diretoria')
  const [comoTabela, setComoTabela] = useState(false)

  const etapas = useMemo<EtapaCascata[]>(() => {
    const c = cascata.data
    if (!c) return []
    return [
      { nome: 'Receita bruta', valor: Number(c.receita_bruta), subtotal: true, cor: '#1D1B19' },
      { nome: 'Política comercial', valor: -Number(c.politica), cor: '#B9B1A8' },
      { nome: 'Acordos Comerciais', valor: -Number(c.acordos_comerciais), cor: '#A94A24', destino: '/verbas/campanhas' },
      { nome: 'Promoção e Ativação', valor: -Number(c.promocao_ativacao), cor: '#D69A80', destino: '/verbas/roi' },
      { nome: 'Compensações Operacionais', valor: -Number(c.compensacoes_operacionais), cor: '#D69A80' },
      { nome: 'Receita líquida', valor: Number(c.receita_liquida), subtotal: true, cor: '#1D1B19' },
    ]
  }, [cascata.data])

  const k = kpis.data
  const c = cascata.data
  const erro = kpis.error ?? cascata.error ?? grupos.error ?? campanha.error ?? pend.error
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (kpis.isLoading || cascata.isLoading) return <Carregando />
  if (!k || !c) return <EstadoVazio titulo="Sem dados para o período" texto="O banco local não devolveu indicadores para jan a out 2026." />

  const investimento = Number(k.investimento)
  const partCs = Number(c.acordos_comerciais) / investimento
  const tituloCascata = `Verbas consomem ${pct(k.trade_sobre_rb, 1)} da receita bruta; o grupo Acordos Comerciais leva ${partCs > 0.45 && partCs < 0.55 ? 'metade' : pct(partCs)} do investimento`
  const sit = campanha.data
  const pctNaMeta = sit ? sit.na_meta / sit.clientes : 0
  const pctProj = sit ? sit.projetam_bater / sit.clientes : 0
  const g = grupos.data

  return (
    <div className="flex flex-col gap-4">
      <Saudacao compacta subtitulo="Resumo do investimento comercial, jan a out 2026" />

      <section aria-label="Indicadores principais"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.3fr_1fr] [&>*>span:first-child]:!min-h-0 [&>*]:!gap-1.5 [&>*]:!px-5 [&>*]:!py-4">
        <KpiCard rotulo="Investimento comercial" prefixo="R$" valor={`${milhoes(investimento)} mi`} para="/verbas/visao-geral"
          comparacao={<><span className="num">{pct(k.pct_orcamento)}</span> do orçamento do período</>}>
          <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-sm bg-superficie-2"><i className="block h-full rounded-sm bg-tinta" style={{ width: pct(k.pct_orcamento) }} /></div>
        </KpiCard>
        <KpiCard rotulo="Trade sobre receita líquida" valor={pct(k.trade_sobre_rl, 1)} para="/verbas/visao-geral?recorte=regiao"
          comparacao={<>{Number(k.trade_sobre_rl) <= META_TRADE_RL ? <StatusBadge tom="ok" icone={Check} contexto="trade-rl">Dentro</StatusBadge> : <StatusBadge tom="atencao" contexto="trade-rl">Acima</StatusBadge>}meta <span className="num">{pct(META_TRADE_RL, 1)}</span></>} />
        <KpiCard rotulo="ROI líquido das ações (Promoção e Ativação)" para="/verbas/roi"
          comparacao="Ingênuo ignora antecipação e canibalização">
          <div className="flex items-end gap-5">
            <div className="flex flex-col"><span className="text-[12px] font-medium text-tinta-3"><Termo>Líquido</Termo></span><span className="num text-[32px] font-semibold leading-[1.05] text-acento">{pct(k.roi_ga_liquido, 0, true)}</span></div>
            <div className="flex flex-col"><span className="text-[12px] font-medium text-tinta-3"><Termo>Ingênuo</Termo></span><span className="num text-[20px] font-medium leading-[1.3] text-tinta-3">{pct(k.roi_ga_ingenuo, 0, true)}</span></div>
          </div>
        </KpiCard>
        <KpiCard rotulo="Passivo de verbas em aberto" prefixo="R$" valor={`${milhoes(k.passivo_aberto)} mi`} para="/verbas/validade" rodapeTom="atencao"
          comparacao={<><Clock aria-hidden className="h-[15px] w-[15px]" /><span><span className="num">{brl(k.passivo_30d)}</span> vencem em 30 dias</span></>} />
      </section>

      {/* Duas colunas empilhadas: à esquerda cascata e "Aguardando" (a linha da Vértice entra na primeira dobra em 1440x900);
          à direita alertas e campanha. A performance por grupo vem depois. */}
      <section className="grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <Cartao rotulo="Cascata gross-to-net" className={CARTAO_JUSTO}>
            <CabecalhoCartao titulo={tituloCascata} dica={explicar('Cascata gross-to-net')} sub={comoTabela ? 'Gross-to-net, jan a out 2026, R$ mi' : 'Gross-to-net, jan a out 2026, R$ mi, eixo a partir de R$ 400 mi'}
              acao={<button type="button" aria-pressed={comoTabela} onClick={() => setComoTabela((v) => !v)} className="link-acento">{comoTabela ? 'Ver como gráfico' : 'Ver como tabela'}</button>} />
            {comoTabela ? (
              <table className="w-full text-[14px]" aria-label="Cascata gross-to-net em tabela">
                <thead><tr className="text-left text-[13px] text-tinta-3"><th scope="col" className="border-b border-linha pb-1.5 font-medium"><Termo contexto="cascata">Etapa</Termo></th><th scope="col" className="border-b border-linha pb-1.5 text-right font-medium"><Termo contexto="cascata">R$ mi</Termo></th></tr></thead>
                <tbody>
                  {etapas.map((e) => (
                    <tr key={e.nome}>
                      <td className={e.subtotal ? 'border-b border-linha py-1.5 font-semibold' : 'border-b border-linha py-1.5'}>
                        {e.destino ? <Link to={e.destino} className="underline underline-offset-[3px] hover:text-acento"><Termo contexto="cascata">{e.nome}</Termo></Link> : <Termo contexto="cascata">{e.nome}</Termo>}
                      </td>
                      <td className="num border-b border-linha py-1.5 text-right">{e.subtotal ? milhoes(e.valor) : `−${milhoes(-e.valor)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              // A cascata padrão tem 320 px; aqui fica mais baixa para o "Aguardando" (linha da Vértice) entrar na primeira dobra
              <div className="-mt-3 [&>div[role=img]]:!h-[152px]">
                <Cascata etapas={etapas} aoClicar={(e) => e.destino && navegar(e.destino)}
                  rotulo={`Cascata: ${etapas.map((e) => `${e.nome} ${e.subtotal ? '' : 'menos '}${milhoes(Math.abs(e.valor))}`).join('; ')}, em R$ milhões.`} />
              </div>
            )}
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-tinta-2">
              <Dica texto={explicar('Receita (subtotal)')}><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-tinta" />Receita (subtotal)</span></Dica>
              <Dica texto={explicar('Política comercial')}><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#B9B1A8]" />Política comercial</span></Dica>
              <Dica texto={explicar('Acordos Comerciais', 'cascata')}><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-acento" />Acordos Comerciais</span></Dica>
              <Dica texto={explicar('Demais grupos de verba')}><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-acento-medio" />Demais grupos de verba</span></Dica>
            </div>
            <div className="mt-2 [&>div>button]:!py-1.5">
              <ComoCalculamos>
                <p>Receita líquida = bruta − política − grupos de verba: {milhoes(c.receita_bruta)} − {milhoes(c.politica)} − {milhoes(c.acordos_comerciais)} − {milhoes(c.promocao_ativacao)} − {milhoes(c.compensacoes_operacionais)} = {milhoes(c.receita_liquida)}</p>
                <p>Investimento comercial = {milhoes(c.acordos_comerciais)} + {milhoes(c.promocao_ativacao)} + {milhoes(c.compensacoes_operacionais)} = {milhoes(investimento)}</p>
                <p>Trade sobre receita líquida = {milhoes(investimento)} ÷ {milhoes(c.receita_liquida)} = {pct(k.trade_sobre_rl, 1)}; sobre a bruta = {pct(k.trade_sobre_rb, 1)}</p>
                <p>Verba é redução de receita (contra-receita, IFRS 15 / CPC 47), líquida de expiração, ajustes e devolução de prebate (clawback) a receber.</p>
              </ComoCalculamos>
            </div>
          </Cartao>
          {pend.isLoading ? <Carregando /> : <TabelaAguardando compacta className={CARTAO_JUSTO} itens={pend.data ?? []} />}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <CartaoAlertas compacto className={CARTAO_JUSTO} alertas={alertas.data} carregando={alertas.isLoading} erro={alertas.error as Error | null} />
          <Cartao rotulo="Campanha ativa" className={CARTAO_JUSTO}>
            <CabecalhoCartao titulo="Campanha Q4 Volume Premium" sub="Campanha ativa" dica={explicar('Campanha ativa')}
              acao={<LinkAcento para={`/verbas/campanhas/${CAMPANHA_ATIVA}`}>Ver campanha</LinkAcento>} />
            {campanha.isLoading ? <Carregando /> : !sit ? <EstadoVazio titulo="Sem dados para o período" /> : (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="num text-[30px] font-semibold leading-none">{sit.na_meta}</span>
                  <span className="text-[14px] text-tinta-2">de <span className="num">{sit.clientes}</span> clientes já na meta (<span className="num">{pct(pctNaMeta)}</span>)</span>
                  <span className="ml-auto"><StatusBadge tom="neutro" icone={Clock} dica={explicar('Faltam semanas', 'campanha')}>faltam {sit.semanas_restantes} semanas</StatusBadge></span>
                </div>
                <div role="img" aria-label={`${pct(pctNaMeta)} dos clientes na meta; projeção de fechamento ${pct(pctProj)}`} className="relative mb-1.5 mt-4 h-2.5 rounded-full bg-superficie-2">
                  <span className="hachura-projecao absolute inset-y-0 left-0 rounded-full" style={{ width: pct(pctProj) }} />
                  <span className="absolute inset-y-0 left-0 rounded-full bg-tinta" style={{ width: pct(pctNaMeta) }} />
                  <span className="absolute -bottom-1.5 -top-1.5 w-0.5 bg-acento" style={{ left: pct(pctProj) }} />
                </div>
                <div className="num flex justify-between text-[12px] text-tinta-3"><span>0</span><span>{sit.clientes / 2}</span><span>{sit.clientes} clientes</span></div>
                <div className="mt-3 grid grid-cols-2 gap-x-5 text-[13px] text-tinta-2">
                  <Dica texto={explicar('Na meta hoje')}><div className="flex items-center gap-2"><i className="h-2 w-3 rounded-sm bg-tinta" />Na meta hoje<b className="num ml-auto text-tinta">{pct(pctNaMeta)}</b></div></Dica>
                  <Dica texto={explicar('Projeção de fechamento')}><div className="flex items-center gap-2"><i className="hachura-projecao h-2 w-3 rounded-sm" />Projeção de fechamento<b className="num ml-auto text-tinta">{pct(pctProj)}</b></div></Dica>
                </div>
              </>
            )}
          </Cartao>
        </div>
      </section>
      <Cartao rotulo="Performance por grupo de verba" className={CARTAO_JUSTO}>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-[16px] leading-snug"><Termo>Como cada grupo de verba está performando</Termo></h2>
          <LinkAcento para="/verbas/visao-geral">Ver visão gerencial</LinkAcento>
        </div>
        {grupos.isLoading ? <Carregando /> : !g ? <EstadoVazio titulo="Sem dados para o período" /> : (
          <div className="grid gap-4 md:grid-cols-3 md:gap-0">
            <button type="button" onClick={() => navegar('/verbas/campanhas/q3-2026-rebate-volume')} className={cx(METRICA_GRUPO, 'md:pr-5')}>
              <h3 className="text-[14px] leading-snug tracking-[-0.01em] group-hover:text-acento"><Termo contexto="grupo">Acordos Comerciais</Termo></h3>
              <span className="num row-span-2 text-right text-[26px] font-semibold leading-tight"><small className="text-[13px] font-medium tracking-normal text-tinta-2">R$ </small>{brlCentavos(g.cs_custo_litro_incremental).replace('R$ ', '')}</span>
              <span className="text-[12px] text-tinta-2"><Termo>Custo por litro incremental</Termo></span>
              <span className="col-span-2 flex flex-wrap items-center gap-2 text-[12px] text-tinta-2">
                {Number(g.cs_custo_litro_incremental) <= META_CUSTO_LITRO ? <StatusBadge tom="ok" icone={Check} contexto="cs">Na meta</StatusBadge> : <StatusBadge tom="atencao" contexto="cs">Acima da meta</StatusBadge>}
                Meta até R$ 2,50
              </span>
            </button>
            <button type="button" onClick={() => navegar('/verbas/roi')} className={cx(METRICA_GRUPO, 'border-linha md:border-l md:px-5')}>
              <h3 className="text-[14px] leading-snug tracking-[-0.01em] group-hover:text-acento"><Termo contexto="grupo">Promoção e Ativação</Termo></h3>
              <span className="num row-span-2 text-right text-[26px] font-semibold leading-tight">{pct(k.roi_ga_liquido, 0, true)}</span>
              <Dica texto={explicar('ROI líquido', 'grupo')}><span className="text-[12px] text-tinta-2">ROI líquido · ingênuo <span className="num">{pct(k.roi_ga_ingenuo, 0, true)}</span></span></Dica>
              <p className="col-span-2 text-[12px] text-tinta-2">Diferença explicada por antecipação de compra e canibalização.</p>
            </button>
            <div className={cx(METRICA_GRUPO, 'border-linha md:border-l md:pl-5')}>
              <h3 className="text-[14px] leading-snug tracking-[-0.01em] group-hover:text-acento"><Termo contexto="grupo">Compensações Operacionais</Termo></h3>
              <span className="num row-span-2 text-right text-[26px] font-semibold leading-tight">{pct(g.ops_pct_recuperado)}</span>
              <span className="text-[12px] text-tinta-2"><Termo>Valor disputado recuperado</Termo></span>
              <span className="col-span-2 flex items-center gap-2 text-[12px] text-tinta-2">
                <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-sm bg-superficie-2"><i className="block h-full bg-tinta" style={{ width: pct(g.ops_pct_recuperado) }} /></span>
                Do valor disputado no período.
              </span>
            </div>
          </div>
        )}
      </Cartao>

    </div>
  )
}
