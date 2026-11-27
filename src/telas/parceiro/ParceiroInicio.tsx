/** Portal do Parceiro · Início (6.21): "Quanto ganho e o que falta para ganhar mais?". */
import { Clock } from 'lucide-react'
import { BarraComMarcos, BotaoLink, Carregando, EstadoVazio, LinkAcento, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela, nomeSegmento } from '@/componentes/base'
import { NOME_PARCEIRO, atingimentoExibido, itemParceiro, numeroAcao, pendentesDeEvidencia, subidaParceiro, useParceiro } from '@/dados/portal'
import { brl, brlCheio, data, litros, mesAno, mesExtenso, pct, plural } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { EN, tr } from '@/lib/idioma'
import { ErroPortal } from './ErroPortal'

/** Dicas do Portal do Cliente: sempre no contexto "parceiro" (texto para o lojista, sem jargão interno). */
const CTX = 'parceiro'
const dicaParceiro = (chave: string) => explicar(chave, CTX)

/** "Restam 3 semanas", "Resta 1 semana"; zero vira "Resta menos de 1 semana". */
function textoSemanas(n: number): string {
  if (n <= 0) return tr('Resta menos de 1 semana', 'Less than 1 week left')
  return tr(`${n === 1 ? 'Resta' : 'Restam'} ${plural(n, 'semana', 'semanas')}`, `${plural(n, 'week', 'weeks')} left`)
}

/** `chave`: termo do glossário quando o título tem parte variável (nome da campanha, mês da máquina). */
function Bloco({ titulo, chave, children, acao }: { titulo: string; chave?: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-3 rounded-lg bg-superficie p-5 shadow-cartao">
      <h2 className="text-[15px] font-semibold text-tinta-2"><Termo dica={dicaParceiro(chave ?? titulo) ?? false}>{titulo}</Termo></h2>
      {children}
      {acao && <div className="mt-auto pt-1">{acao}</div>}
    </section>
  )
}

export default function ParceiroInicio() {
  const q = useParceiro()
  if (q.error) return <ErroPortal mensagem={tr('Não conseguimos carregar seus dados agora.', "We couldn't load your data right now.")} aoTentar={() => q.refetch()} />
  if (!q.data) return <Carregando texto={tr('Carregando seus dados', 'Loading your data')} />
  const d = q.data
  const disponivel = d.beneficios.filter((b) => b.validade >= HOJE).reduce((s, b) => s + Number(b.disponivel), 0)
  const sub = subidaParceiro(d)
  const pend = pendentesDeEvidencia(d)
  const camp = d.campanhas.find((c) => c.status === 'ativa')
  const mesMaq = d.maquinaMes[d.maquinaMes.length - 1]
  // recentes: saldo ainda disponível primeiro, depois os créditos emitidos (nota de crédito com número)
  const recentes = [
    ...d.beneficios.filter((b) => Number(b.disponivel) > 0 && b.validade >= HOJE).map((b) => ({ chave: b.codigo, tipo: b.tipo_verba, mes: b.competencia, valor: Number(b.disponivel), total: Number(b.valor), validade: b.validade, nota: null as string | null, emissao: null as string | null })),
    ...d.notas.map((n) => ({ chave: n.numero, tipo: n.tipo_verba, mes: n.competencia, valor: Number(n.valor), total: Number(n.valor), validade: null as string | null, nota: n.numero, emissao: n.emissao })),
  ].slice(0, 3)
  const mesAtual = mesExtenso(HOJE)
  const tipoNome = (codigo: string) => NOME_PARCEIRO[codigo] ?? d.tipos.find((t) => t.codigo === codigo)?.nome ?? codigo

  return (
    <>
      <div>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">{tr(`Olá, ${d.cadastro?.nome_fantasia}`, `Hi, ${d.cadastro?.nome_fantasia}`)}</h1>
        <p className="mt-1 text-tinta-2">{tr('Quanto você ganha e o que falta para ganhar mais.', 'What you earn and what it takes to earn more.')}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Bloco titulo={tr('Benefícios disponíveis', 'Available benefits')} chave="Benefícios disponíveis" acao={<LinkAcento para="/parceiro/beneficios">{tr('Ver meus benefícios', 'See my benefits')}</LinkAcento>}>
          <Dica texto={dicaParceiro('Benefícios disponíveis')}><p className="num w-fit text-[32px] font-semibold leading-none">{brl(disponivel)}</p></Dica>
          <p className="text-[14px] text-tinta-2">{disponivel > 0 ? tr('prontos para usar com seu vendedor', 'ready to use with your sales rep') : tr('Nenhum saldo livre agora. Novos benefícios aparecem quando o trimestre for apurado.', 'No available balance right now. New benefits show up once the quarter is closed.')}</p>
        </Bloco>
        <Bloco titulo={tr('Seu nível', 'Your tier')} chave="Seu nível" acao={<LinkAcento para="/parceiro/metas">{tr('Como funciona', 'How it works')}</LinkAcento>}>
          <SeloSegmento codigo={d.segmento?.segmento} grande />
          {sub ? (
            <p className="text-[15px]">{EN
              ? <>Buy <Dica texto={dicaParceiro('Compre para subir')}><b className="num">{litros(sub.necessario)}</b></Dica> or more in {mesAtual} to move up to <b>{d.segmento?.proximo_nome}</b>. You've bought <b className="num">{litros(sub.comprado)}</b>.</>
              : <>Compre <Dica texto={dicaParceiro('Compre para subir')}><b className="num">{litros(sub.necessario)}</b></Dica> ou mais em {mesAtual} e suba para <b>{d.segmento?.proximo_nome}</b>. Você já comprou <b className="num">{litros(sub.comprado)}</b>.</>}</p>
          ) : <p className="text-[15px]">{tr('Você está no nível mais alto. Continue comprando para manter os benefícios.', "You're at the highest tier. Keep buying to keep your benefits.")}</p>}
        </Bloco>
        <Bloco titulo={pend.length > 0 ? tr('Pedimos sua evidência', 'We need your evidence') : tr('Envios pendentes', 'Pending submissions')} chave={pend.length > 0 ? 'Pedimos sua evidência' : 'Envios pendentes'}
          acao={pend.length > 0 ? <BotaoLink para={`/parceiro/evidencias/enviar?acao=${pend[0].acao.codigo}`} variante="primario">{tr('Enviar agora', 'Send now')}</BotaoLink> : <BotaoLink para="/parceiro/evidencias/enviar">{tr('Enviar evidência', 'Send evidence')}</BotaoLink>}>
          {pend.length > 0 ? (
            <>
              <Dica texto={dicaParceiro('Pedimos sua evidência')}><p className="num w-fit text-[32px] font-semibold leading-none">{pend.length}</p></Dica>
              <p className="text-[14px]">{tipoNome(pend[0].acao.tipo_verba)} ({numeroAcao(pend[0].acao.codigo)}): {pend[0].itens.map((i) => itemParceiro(i.item).toLowerCase()).join(', ')}</p>
            </>
          ) : <p className="text-[14px] text-tinta-2">{tr('Nada pendente por aqui. Avisamos quando precisarmos de algo.', "Nothing pending here. We'll let you know when we need something.")}</p>}
        </Bloco>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {camp && (
          <Bloco titulo={tr(`${camp.nome} · até ${data(camp.fim)}`, `${camp.nome} · through ${data(camp.fim)}`)} chave="Campanha" acao={<LinkAcento para="/parceiro/metas">{tr('Ver minhas metas', 'See my targets')}</LinkAcento>}>
            {(() => {
              const dias = Math.max(1, diasEntre(camp.inicio, HOJE) + 1)
              const total = diasEntre(camp.inicio, camp.fim) + 1
              const ritmo = (Number(camp.realizado_litros) / dias) * total
              const faltam = Math.max(0, Number(camp.meta_litros) - Number(camp.realizado_litros))
              return (
                <>
                  <p className="text-[15px]">{EN
                    ? <>You bought <b className="num">{litros(camp.realizado_litros)}</b> of <b className="num">{litros(camp.meta_litros)}</b> in Veltra Premium lines ({pct(Number(camp.realizado_litros) / Number(camp.meta_litros))}). Campaign projection: at your current pace, you will close at <b className="num">{pct(ritmo / Number(camp.meta_litros))}</b> of the target. If you hit the target, you get <Dica texto={dicaParceiro('De volta')}><b className="num">{pct(camp.taxa_efetiva, 1)}</b></Dica> back.</>
                    : <>Você comprou <b className="num">{litros(camp.realizado_litros)}</b> de <b className="num">{litros(camp.meta_litros)}</b> em linhas Premium da Veltra ({pct(Number(camp.realizado_litros) / Number(camp.meta_litros))}). Projeção da campanha: no ritmo atual, você fecha com <b className="num">{pct(ritmo / Number(camp.meta_litros))}</b> da meta. Se bater a meta, você ganha <Dica texto={dicaParceiro('De volta')}><b className="num">{pct(camp.taxa_efetiva, 1)}</b></Dica> de volta.</>}</p>
                  <VerComoTabela rotulo={tr('barra', 'bar')} tabela={<TabelaSimples contexto={CTX} cabecalho={[tr('Campanha', 'Campaign'), tr('Litros', 'Liters')]} linhas={[
                    [tr('Você já comprou', "You've bought"), litros(camp.realizado_litros)], [tr('Projeção da campanha no ritmo atual', 'Campaign projection at current pace'), litros(ritmo)], [tr('Meta da campanha', 'Campaign target'), litros(camp.meta_litros)], [tr('Falta para a meta', 'Left to reach the target'), litros(faltam)]]} />}>
                    <BarraComMarcos valor={Number(camp.realizado_litros)} projecao={ritmo} maximo={Math.max(ritmo, Number(camp.meta_litros)) * 1.05} rotulo={tr(`Campanha de linhas Premium: ${litros(camp.realizado_litros)} de ${litros(camp.meta_litros)}; projeção no ritmo atual ${litros(ritmo)}`, `Premium lines campaign: ${litros(camp.realizado_litros)} of ${litros(camp.meta_litros)}; projection at current pace ${litros(ritmo)}`)}
                      marcos={[{ valor: Number(camp.meta_litros), rotulo: tr('meta', 'target') }]} />
                  </VerComoTabela>
                  <Dica texto={dicaParceiro('Falta para a meta')}><p className="text-[13px] text-tinta-2"><Clock aria-hidden className="mr-1 inline h-3.5 w-3.5" />{faltam > 0
                    ? tr(`Faltam ${litros(faltam)} para a meta. ${textoSemanas(Math.floor(diasEntre(HOJE, camp.fim) / 7))}.`, `${litros(faltam)} left to reach the target. ${textoSemanas(Math.floor(diasEntre(HOJE, camp.fim) / 7))}.`)
                    : tr('Meta batida.', 'Target reached.')} {tr(`A campanha usa o nível que você tinha em ${data(camp.inicio)} (${nomeSegmento(camp.segmento_congelado)}).`, `The campaign uses the tier you had on ${data(camp.inicio)} (${nomeSegmento(camp.segmento_congelado)}).`)}</p></Dica>
                </>
              )
            })()}
          </Bloco>
        )}
        {d.maquina && mesMaq && (
          <Bloco titulo={tr(`Sua máquina tintométrica · ${mesAno(mesMaq.mes)}`, `Your tinting machine · ${mesAno(mesMaq.mes)}`)} chave="Sua máquina tintométrica" acao={<LinkAcento para="/parceiro/maquina">{tr('Ver minha máquina', 'See my machine')}</LinkAcento>}>
            <p className="text-[15px]">{tr('Compra de bases e corantes', 'Bases and colorants purchased')}: <b className="num">{brlCheio(mesMaq.compra)}</b> {tr('de', 'of')} <b className="num">{brlCheio(mesMaq.meta)}</b> ({pct(atingimentoExibido(mesMaq.atingimento))}).</p>
            <VerComoTabela rotulo={tr('barra', 'bar')} tabela={<TabelaSimples contexto={CTX} cabecalho={[tr('Máquina', 'Machine'), tr('Valor', 'Amount')]} linhas={[
              [tr('Compra de bases e corantes', 'Bases and colorants purchased'), brlCheio(mesMaq.compra)], [tr('Meta do mês', 'Monthly target'), brlCheio(mesMaq.meta)], [tr('Atingimento', 'Attainment'), pct(atingimentoExibido(mesMaq.atingimento))], [tr('Marcos da meta', 'Target milestones'), tr('80%, 90% e 100%', '80%, 90% and 100%')]]} />}>
              <BarraComMarcos valor={Number(mesMaq.atingimento)} maximo={1.1} rotulo={tr(`${pct(atingimentoExibido(mesMaq.atingimento))} da meta`, `${pct(atingimentoExibido(mesMaq.atingimento))} of target`)}
                marcos={[{ valor: 0.8, rotulo: '80%' }, { valor: 0.9, rotulo: '90%' }, { valor: 1, rotulo: '100%' }]} />
            </VerComoTabela>
            <p className="text-[14px]"><Termo dica={dicaParceiro('Você recebe de volta')}>{tr('Você recebe de volta', 'You get back')}</Termo>: <b className="num">{brl(mesMaq.valor_pago_industria)}</b> ({tr(`${pct(mesMaq.pct_parcela)} do aluguel de ${brl(mesMaq.valor_parcela_base)}`, `${pct(mesMaq.pct_parcela)} of the ${brl(mesMaq.valor_parcela_base)} rent`)}); {tr('você paga', 'you pay')} <b className="num">{brl(mesMaq.valor_pago_cliente)}</b>.</p>
            {Number(mesMaq.atingimento) < 1 && <p className="text-[13px] text-tinta-2">{tr(
              `Faltaram ${brlCheio(Number(mesMaq.meta) - Number(mesMaq.compra))} para chegar a 100% e receber de volta todo o aluguel da máquina.`,
              `You were ${brlCheio(Number(mesMaq.meta) - Number(mesMaq.compra))} short of 100%, which gets you the full machine rent back.`,
            )}</p>}
          </Bloco>
        )}
      </div>

      <Bloco titulo={tr('Meus benefícios recentes', 'My recent benefits')} chave="Meus benefícios recentes" acao={<LinkAcento para="/parceiro/beneficios">{tr('Ver todos', 'See all')}</LinkAcento>}>
        {recentes.length === 0 ? <EstadoVazio titulo={tr('Você ainda não tem benefícios.', "You don't have any benefits yet.")} texto={tr('Eles aparecem aqui depois que o trimestre é apurado.', 'They show up here once the quarter is closed.')} /> : (
          <ul className="flex flex-col divide-y divide-linha">
            {recentes.map((b) => (
              <li key={b.chave} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                <span><b>{tipoNome(b.tipo)}</b><span className="block text-[12px] text-tinta-3">{mesAno(b.mes)}{b.nota ? tr(` · nota de crédito ${b.nota}`, ` · credit note ${b.nota}`) : ''}</span></span>
                {/* com saldo livre, o valor em destaque é o disponível (o mesmo que soma no cartão "Benefícios disponíveis") */}
                <span className="text-right">{b.validade
                  ? <><b className="num">{brlCheio(b.valor)}</b><Termo dica={dicaParceiro('Disponível de')} className="block text-[12px] text-tinta-2">{tr(`disponíveis de ${brlCheio(b.total)}`, `of ${brlCheio(b.total)} available`)}</Termo><span className="block"><StatusBadge tom="ok" dica={dicaParceiro('Use até')}>{tr(`Use até ${data(b.validade)}`, `Use by ${data(b.validade)}`)}</StatusBadge></span></>
                  : <><b className="num">{brl(b.valor)}</b><span className="block"><StatusBadge tom="neutro" dica={dicaParceiro('Crédito emitido')}>{tr(`Crédito emitido em ${data(b.emissao)}`, `Credit issued on ${data(b.emissao)}`)}</StatusBadge></span></>}</span>
              </li>
            ))}
          </ul>
        )}
      </Bloco>
    </>
  )
}
