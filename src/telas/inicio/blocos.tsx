/** Blocos comuns do Início: saudação, alertas e "Aguardando você". */
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Info, OctagonAlert } from 'lucide-react'
import { Botao, CabecalhoCartao, Cartao, Carregando, EstadoVazio, Erro, LinkAcento, StatusBadge, BadgePrazo, cx } from '@/componentes/base'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import type { Alerta } from '@/dados/alertas'
import type { PendenciaAprovacao } from '@/dados/consulta'
import { brl, pct } from '@/lib/formato'
import { prazoSla } from '@/lib/datas'
import { metricaLegivel } from '@/lib/logicas'
import { usePerfil } from '@/lib/sessao'
import { tr } from '@/lib/idioma'

export function Saudacao({ subtitulo, pergunta, acao, compacta }: { subtitulo: string; pergunta?: string; acao?: ReactNode; compacta?: boolean }) {
  const perfil = usePerfil()
  const primeiro = perfil.nome.split(' ')[0]
  if (compacta) {
    // Versão de uma linha para telas que precisam caber sem rolagem (Início da Diretoria)
    return (
      <section className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.03em]">{tr(`Bom dia, ${primeiro}`, `Good morning, ${primeiro}`)}</h1>
        <p className="text-[15px] text-tinta-2">{subtitulo}</p>
        {acao}
      </section>
    )
  }
  return (
    <section className="flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 className="text-[36px] font-semibold leading-[1.1] tracking-[-0.032em]">{tr(`Bom dia, ${primeiro}`, `Good morning, ${primeiro}`)}</h1>
        <p className="mt-2 text-[16px] text-tinta-2">{subtitulo}</p>
        {pergunta && <p className="mt-1 text-[13px] text-tinta-3">{pergunta}</p>}
      </div>
      {acao}
    </section>
  )
}

const ESTILO_ALERTA = {
  critico: { caixa: 'bg-critico-bg shadow-[inset_3px_0_0_var(--c-critico)]', icone: 'bg-critico text-white', nivel: 'text-critico', chave: 'Crítico', rotulo: tr('Crítico', 'Critical'), Icone: OctagonAlert },
  atencao: { caixa: 'bg-superficie shadow-[inset_0_0_0_1px_#EBD9B8]', icone: 'bg-atencao-bg text-atencao', nivel: 'text-atencao', chave: 'Atenção', rotulo: tr('Atenção', 'Warning'), Icone: AlertTriangle },
  info: { caixa: 'bg-superficie shadow-[inset_0_0_0_1px_var(--c-linha)]', icone: 'bg-info-bg text-info', nivel: 'text-info', chave: 'Informação', rotulo: tr('Informação', 'Info'), Icone: Info },
}

export function ListaAlertas({ alertas, compacto }: { alertas: Alerta[]; compacto?: boolean }) {
  if (alertas.length === 0) return <EstadoVazio titulo={tr('Nenhum alerta para você agora.', 'No alerts for you right now.')} />
  return (
    <div className={cx('flex flex-col', compacto ? 'gap-2' : 'gap-3')}>
      {alertas.map((a) => {
        const e = ESTILO_ALERTA[a.nivel]
        return (
          <div key={a.chave} className={cx('grid grid-cols-[auto_1fr] rounded-md', compacto ? 'gap-2.5 px-3 py-2.5' : 'gap-3 p-4', e.caixa)}>
            <span className={cx('grid place-items-center rounded-lg', compacto ? 'h-6 w-6' : 'h-[30px] w-[30px]', e.icone)}><e.Icone aria-hidden className={compacto ? 'h-[15px] w-[15px]' : 'h-[18px] w-[18px]'} /></span>
            <div>
              {compacto ? (
                <p className="text-[13px] leading-[1.4]"><Dica texto={explicar(e.chave)}><b className={cx('text-[12px]', e.nivel)}>{e.rotulo}:</b></Dica> {a.texto}</p>
              ) : (
                <>
                  <Dica texto={explicar(e.chave)}><span className={cx('mb-0.5 block text-[12px] font-bold', e.nivel)}>{e.rotulo}</span></Dica>
                  <p className="leading-[1.45]">{a.texto}</p>
                </>
              )}
              {a.rotuloLink && (
                <div className={compacto ? 'mt-0.5' : 'mt-2'}>{a.para ? <LinkAcento para={a.para}>{a.rotuloLink}</LinkAcento> : <span className="text-[13px] text-tinta-3">{a.rotuloLink}</span>}</div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function CartaoAlertas({ alertas, carregando, erro, compacto, className }: {
  alertas: Alerta[] | undefined; carregando: boolean; erro?: Error | null; compacto?: boolean; className?: string
}) {
  const n = (nivel: Alerta['nivel']) => (alertas ?? []).filter((a) => a.nivel === nivel).length
  return (
    <Cartao rotulo={tr('Alertas', 'Alerts')} className={className}>
      <CabecalhoCartao titulo={tr('Alertas', 'Alerts')} dica={explicar('Alertas')} sub={tr('O que pede decisão esta semana', 'What needs a decision this week')}
        acao={
          <Dica texto={explicar('Contagem', 'alertas')}><div className="flex gap-2" aria-label={tr('Contagem por nível', 'Count by level')}>
            {n('critico') > 0 && <StatusBadge tom="critico">{n('critico')} <span className="sr-only">{tr('críticos', 'critical')}</span></StatusBadge>}
            {n('atencao') > 0 && <StatusBadge tom="atencao">{n('atencao')} <span className="sr-only">{tr('de atenção', 'warnings')}</span></StatusBadge>}
          </div></Dica>
        } />
      {erro ? <Erro mensagem={erro.message} /> : carregando ? <Carregando /> : <ListaAlertas alertas={alertas ?? []} compacto={compacto} />}
    </Cartao>
  )
}

/** Retorno esperado da pendência, com a unidade: ROI líquido (ações com ROI medido) ou a métrica do tipo. */
export function metricaPrevista(p: { roi_previsto_liquido?: number | null; metrica_prevista: string | null }): ReactNode {
  if (p.roi_previsto_liquido !== null && p.roi_previsto_liquido !== undefined) {
    return <><span className="num">{pct(p.roi_previsto_liquido, 0, true)}</span> <span className="text-[13px] text-tinta-2">{tr('ROI líquido previsto', 'expected net ROI')}</span></>
  }
  return metricaLegivel(p.metrica_prevista)
}

const TITULO_AGUARDANDO = tr('Aguardando sua aprovação', 'Awaiting your approval')

export function TabelaAguardando({ itens, titulo = TITULO_AGUARDANDO, compacta, className }: {
  itens: PendenciaAprovacao[]; titulo?: string; compacta?: boolean; className?: string
}) {
  const navegar = useNavigate()
  // Versão compacta (Início da Diretoria sem rolagem): mesmas colunas, linhas mais baixas
  const py = compacta ? 'py-1.5' : 'py-4'
  const pbCab = compacta ? 'pb-2' : 'pb-3'
  const px = compacta ? 'px-2.5' : 'px-4'
  const valor = compacta ? 'whitespace-nowrap text-[14px]' : 'text-[16px]'
  return (
    <Cartao rotulo={titulo} className={className}>
      <CabecalhoCartao titulo={titulo} dica={titulo === TITULO_AGUARDANDO ? explicar('Aguardando sua aprovação') : undefined}
        sub={tr(`${itens.length} ${itens.length === 1 ? 'ação' : 'ações'}, ordenadas pelo prazo`, `${itens.length} ${itens.length === 1 ? 'action' : 'actions'}, sorted by due date`)}
        acao={<LinkAcento para="/pendencias">{tr('Ver todas as pendências', 'View full Inbox')}</LinkAcento>} />
      {itens.length === 0 ? <EstadoVazio titulo={tr('Nada aguardando sua aprovação.', 'Nothing awaiting your approval.')} texto={tr('Quando uma ação chegar na sua etapa, ela aparece aqui.', 'When an action reaches your step, it shows up here.')} /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[13px] text-tinta-3">
                <th scope="col" className={`border-b border-linha ${pbCab} font-medium`}><Termo contexto="aprovacao" dica={explicar(compacta ? 'Ação e cliente' : 'Ação', 'aprovacao')}>{compacta ? tr('Ação e cliente', 'Action & customer') : tr('Ação', 'Action')}</Termo></th>
                {!compacta && <th scope="col" className={`border-b border-linha ${px} ${pbCab} font-medium`}><Termo contexto="aprovacao" dica={explicar('Cliente', 'aprovacao')}>{tr('Cliente', 'Customer')}</Termo></th>}
                <th scope="col" className={`border-b border-linha ${px} ${pbCab} text-right font-medium`}><Termo contexto="aprovacao" dica={explicar('Valor', 'aprovacao')}>{tr('Valor', 'Amount')}</Termo></th>
                <th scope="col" className={`border-b border-linha ${px} ${pbCab} font-medium`}><Termo contexto="aprovacao" dica={explicar('Retorno esperado', 'aprovacao')}>{tr('Retorno esperado', 'Forecast ROI')}</Termo></th>
                <th scope="col" className={`border-b border-linha ${px} ${pbCab} font-medium`}><Termo contexto="aprovacao" dica={explicar('Prazo', 'aprovacao')}>{tr('Prazo', 'Due date')}</Termo></th>
                <th scope="col" className={`border-b border-linha ${pbCab}`}><span className="sr-only">{tr('Decidir', 'Decide')}</span></th>
              </tr>
            </thead>
            <tbody>
              {itens.map((p) => {
                const prazo = prazoSla(p.prazo)
                return (
                  <tr key={p.codigo} className="hover:bg-[#FCFBF9]">
                    <td className={`border-b border-linha ${py} font-semibold ${compacta ? 'whitespace-nowrap' : ''}`}>
                      <Link to={`/verbas/acoes/${p.codigo}`} className="hover:underline">{p.tipo_nome}</Link>
                      {/* Na versão compacta o cliente vai sob a ação, para a linha não quebrar em três */}
                      {compacta && <span className="block text-[12px] font-normal text-tinta-2">{p.cliente}</span>}
                    </td>
                    {!compacta && <td className={`border-b border-linha ${px} ${py}`}>{p.cliente}</td>}
                    <td className={`num border-b border-linha ${px} ${py} text-right ${valor} font-semibold`}>{brl(p.valor)}</td>
                    <td className={`border-b border-linha ${px} ${py} ${compacta ? "min-w-[10rem]" : ""}`}>{metricaPrevista(p)}</td>
                    <td className={`whitespace-nowrap border-b border-linha ${px} ${py}`}><BadgePrazo {...prazo} /></td>
                    <td className={`border-b border-linha ${py} text-right`}>
                      <span className="inline-flex gap-2">
                        <Botao variante="primario" onClick={() => navegar(`/pendencias?painel=${p.codigo}`)} aria-label={tr(`Revisar e aprovar ${p.tipo_nome}, ${p.cliente}`, `Review and approve ${p.tipo_nome}, ${p.cliente}`)}>{tr('Aprovar', 'Approve')}</Botao>
                        <Botao onClick={() => navegar(`/verbas/acoes/${p.codigo}`)} aria-label={tr(`Ver ${p.tipo_nome}, ${p.cliente}`, `View ${p.tipo_nome}, ${p.cliente}`)}>{tr('Ver', 'View')}</Botao>
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  )
}
