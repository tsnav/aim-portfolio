/** Portal do Parceiro · Início (6.21): "Quanto ganho e o que falta para ganhar mais?". */
import { Clock } from 'lucide-react'
import { BarraComMarcos, BotaoLink, Carregando, EstadoVazio, LinkAcento, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela, nomeSegmento } from '@/componentes/base'
import { NOME_PARCEIRO, atingimentoExibido, itemParceiro, numeroAcao, pendentesDeEvidencia, subidaParceiro, useParceiro } from '@/dados/portal'
import { brl, brlCheio, data, litros, mesAno, mesExtenso, pct, plural } from '@/lib/formato'
import { HOJE, diasEntre } from '@/lib/datas'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { ErroPortal } from './ErroPortal'

/** Dicas do Portal do Cliente: sempre no contexto "parceiro" (texto para o lojista, sem jargão interno). */
const CTX = 'parceiro'
const dicaParceiro = (chave: string) => explicar(chave, CTX)

/** "Restam 3 semanas", "Resta 1 semana"; zero vira "Resta menos de 1 semana". */
function textoSemanas(n: number): string {
  if (n <= 0) return 'Resta menos de 1 semana'
  return `${n === 1 ? 'Resta' : 'Restam'} ${plural(n, 'semana', 'semanas')}`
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
  if (q.error) return <ErroPortal mensagem="Não conseguimos carregar seus dados agora." aoTentar={() => q.refetch()} />
  if (!q.data) return <Carregando texto="Carregando seus dados" />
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
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">Olá, {d.cadastro?.nome_fantasia}</h1>
        <p className="mt-1 text-tinta-2">Quanto você ganha e o que falta para ganhar mais.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Bloco titulo="Benefícios disponíveis" acao={<LinkAcento para="/parceiro/beneficios">Ver meus benefícios</LinkAcento>}>
          <Dica texto={dicaParceiro('Benefícios disponíveis')}><p className="num w-fit text-[32px] font-semibold leading-none">{brl(disponivel)}</p></Dica>
          <p className="text-[14px] text-tinta-2">{disponivel > 0 ? 'prontos para usar com seu vendedor' : 'Nenhum saldo livre agora. Novos benefícios aparecem quando o trimestre for apurado.'}</p>
        </Bloco>
        <Bloco titulo="Seu nível" acao={<LinkAcento para="/parceiro/metas">Como funciona</LinkAcento>}>
          <SeloSegmento codigo={d.segmento?.segmento} grande />
          {sub ? (
            <p className="text-[15px]">Compre <Dica texto={dicaParceiro('Compre para subir')}><b className="num">{litros(sub.necessario)}</b></Dica> ou mais em {mesAtual} e suba para <b>{d.segmento?.proximo_nome}</b>. Você já comprou <b className="num">{litros(sub.comprado)}</b>.</p>
          ) : <p className="text-[15px]">Você está no nível mais alto. Continue comprando para manter os benefícios.</p>}
        </Bloco>
        <Bloco titulo={pend.length > 0 ? 'Pedimos sua evidência' : 'Envios pendentes'} acao={pend.length > 0 ? <BotaoLink para={`/parceiro/evidencias/enviar?acao=${pend[0].acao.codigo}`} variante="primario">Enviar agora</BotaoLink> : <BotaoLink para="/parceiro/evidencias/enviar">Enviar evidência</BotaoLink>}>
          {pend.length > 0 ? (
            <>
              <Dica texto={dicaParceiro('Pedimos sua evidência')}><p className="num w-fit text-[32px] font-semibold leading-none">{pend.length}</p></Dica>
              <p className="text-[14px]">{tipoNome(pend[0].acao.tipo_verba)} ({numeroAcao(pend[0].acao.codigo)}): {pend[0].itens.map((i) => itemParceiro(i.item).toLowerCase()).join(', ')}</p>
            </>
          ) : <p className="text-[14px] text-tinta-2">Nada pendente por aqui. Avisamos quando precisarmos de algo.</p>}
        </Bloco>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {camp && (
          <Bloco titulo={`${camp.nome} · até ${data(camp.fim)}`} chave="Campanha" acao={<LinkAcento para="/parceiro/metas">Ver minhas metas</LinkAcento>}>
            {(() => {
              const dias = Math.max(1, diasEntre(camp.inicio, HOJE) + 1)
              const total = diasEntre(camp.inicio, camp.fim) + 1
              const ritmo = (Number(camp.realizado_litros) / dias) * total
              const faltam = Math.max(0, Number(camp.meta_litros) - Number(camp.realizado_litros))
              return (
                <>
                  <p className="text-[15px]">Você comprou <b className="num">{litros(camp.realizado_litros)}</b> de <b className="num">{litros(camp.meta_litros)}</b> em linhas Premium da Veltra ({pct(Number(camp.realizado_litros) / Number(camp.meta_litros))}). Projeção da campanha: no ritmo atual, você fecha com <b className="num">{pct(ritmo / Number(camp.meta_litros))}</b> da meta. Se bater a meta, você ganha <Dica texto={dicaParceiro('De volta')}><b className="num">{pct(camp.taxa_efetiva, 1)}</b></Dica> de volta.</p>
                  <VerComoTabela rotulo="barra" tabela={<TabelaSimples contexto={CTX} cabecalho={['Campanha', 'Litros']} linhas={[
                    ['Você já comprou', litros(camp.realizado_litros)], ['Projeção da campanha no ritmo atual', litros(ritmo)], ['Meta da campanha', litros(camp.meta_litros)], ['Falta para a meta', litros(faltam)]]} />}>
                    <BarraComMarcos valor={Number(camp.realizado_litros)} projecao={ritmo} maximo={Math.max(ritmo, Number(camp.meta_litros)) * 1.05} rotulo={`Campanha de linhas Premium: ${litros(camp.realizado_litros)} de ${litros(camp.meta_litros)}; projeção no ritmo atual ${litros(ritmo)}`}
                      marcos={[{ valor: Number(camp.meta_litros), rotulo: 'meta' }]} />
                  </VerComoTabela>
                  <Dica texto={dicaParceiro('Falta para a meta')}><p className="text-[13px] text-tinta-2"><Clock aria-hidden className="mr-1 inline h-3.5 w-3.5" />{faltam > 0 ? `Faltam ${litros(faltam)} para a meta. ${textoSemanas(Math.floor(diasEntre(HOJE, camp.fim) / 7))}.` : 'Meta batida.'} A campanha usa o nível que você tinha em {data(camp.inicio)} ({nomeSegmento(camp.segmento_congelado)}).</p></Dica>
                </>
              )
            })()}
          </Bloco>
        )}
        {d.maquina && mesMaq && (
          <Bloco titulo={`Sua máquina tintométrica · ${mesAno(mesMaq.mes)}`} chave="Sua máquina tintométrica" acao={<LinkAcento para="/parceiro/maquina">Ver minha máquina</LinkAcento>}>
            <p className="text-[15px]">Compra de bases e corantes: <b className="num">{brlCheio(mesMaq.compra)}</b> de <b className="num">{brlCheio(mesMaq.meta)}</b> ({pct(atingimentoExibido(mesMaq.atingimento))}).</p>
            <VerComoTabela rotulo="barra" tabela={<TabelaSimples contexto={CTX} cabecalho={['Máquina', 'Valor']} linhas={[
              ['Compra de bases e corantes', brlCheio(mesMaq.compra)], ['Meta do mês', brlCheio(mesMaq.meta)], ['Atingimento', pct(atingimentoExibido(mesMaq.atingimento))], ['Marcos da meta', '80%, 90% e 100%']]} />}>
              <BarraComMarcos valor={Number(mesMaq.atingimento)} maximo={1.1} rotulo={`${pct(atingimentoExibido(mesMaq.atingimento))} da meta`}
                marcos={[{ valor: 0.8, rotulo: '80%' }, { valor: 0.9, rotulo: '90%' }, { valor: 1, rotulo: '100%' }]} />
            </VerComoTabela>
            <p className="text-[14px]"><Termo dica={dicaParceiro('Você recebe de volta')}>Você recebe de volta</Termo>: <b className="num">{brl(mesMaq.valor_pago_industria)}</b> ({pct(mesMaq.pct_parcela)} do aluguel de {brl(mesMaq.valor_parcela_base)}); você paga <b className="num">{brl(mesMaq.valor_pago_cliente)}</b>.</p>
            {Number(mesMaq.atingimento) < 1 && <p className="text-[13px] text-tinta-2">Faltaram {brlCheio(Number(mesMaq.meta) - Number(mesMaq.compra))} para chegar a 100% e receber de volta todo o aluguel da máquina.</p>}
          </Bloco>
        )}
      </div>

      <Bloco titulo="Meus benefícios recentes" acao={<LinkAcento para="/parceiro/beneficios">Ver todos</LinkAcento>}>
        {recentes.length === 0 ? <EstadoVazio titulo="Você ainda não tem benefícios." texto="Eles aparecem aqui depois que o trimestre é apurado." /> : (
          <ul className="flex flex-col divide-y divide-linha">
            {recentes.map((b) => (
              <li key={b.chave} className="flex items-center justify-between gap-3 py-3 text-[14px]">
                <span><b>{tipoNome(b.tipo)}</b><span className="block text-[12px] text-tinta-3">{mesAno(b.mes)}{b.nota ? ` · nota de crédito ${b.nota}` : ''}</span></span>
                {/* com saldo livre, o valor em destaque é o disponível (o mesmo que soma no cartão "Benefícios disponíveis") */}
                <span className="text-right">{b.validade
                  ? <><b className="num">{brlCheio(b.valor)}</b><Termo dica={dicaParceiro('Disponível de')} className="block text-[12px] text-tinta-2">disponíveis de {brlCheio(b.total)}</Termo><span className="block"><StatusBadge tom="ok" dica={dicaParceiro('Use até')}>Use até {data(b.validade)}</StatusBadge></span></>
                  : <><b className="num">{brl(b.valor)}</b><span className="block"><StatusBadge tom="neutro" dica={dicaParceiro('Crédito emitido')}>Crédito emitido em {data(b.emissao)}</StatusBadge></span></>}</span>
              </li>
            ))}
          </ul>
        )}
      </Bloco>
    </>
  )
}
