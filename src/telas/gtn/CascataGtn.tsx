/** Gross-to-Net · Cascata: "Quanto da receita bruta vira receita líquida e onde o investimento comercial pesa mais?" */
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import {
  CabecalhoCartao, CabecalhoPagina, Cartao, Carregando, Chip, ComoCalculamos, Erro, EstadoVazio, GradeKpis, KpiCard,
  LinkAcento, Nota, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela,
} from '@/componentes/base'
import { Cascata, type EtapaCascata } from '@/componentes/Cascata'
import { Dica, Termo } from '@/componentes/Dica'
import { PainelLateral } from '@/componentes/PainelLateral'
import { TabelaDados, type Coluna } from '@/componentes/TabelaDados'
import { useCascata, useKpisDiretoria, type Cascata as TotaisCascata } from '@/dados/consulta'
import {
  GRUPOS, NOME_GRUPO, soma, useClientesGtn, useOrcamentoGtn, useTiposGtn, type ClienteGtn, type Grupo, type TipoGtn,
} from '@/dados/gtn'
import { PERIODO_ROTULO } from '@/lib/datas'
import { explicar } from '@/lib/glossario'
import { brl, milhoes, pct } from '@/lib/formato'
import { Migalhas } from '@/shell/Layout'
import { COR_GRUPO, Legenda, LinhaBarra, Ponte, textoEixo, useRecorte } from './comum'
import { AvisosTributarios } from './AvisosTributarios'

const META_TRADE_RL = 0.11 // mesma meta do Início da Diretoria
const DESTINO: Record<string, Grupo> = { 'Acordos Comerciais': 'acordos', 'Promoção e Ativação': 'promocao', 'Compensações Operacionais': 'compensacoes' }

function etapasDe(c: TotaisCascata): EtapaCascata[] {
  return [
    { nome: 'Receita bruta', valor: Number(c.receita_bruta), subtotal: true, cor: '#1D1B19' },
    { nome: 'Política comercial', valor: -Number(c.politica), cor: '#B9B1A8' },
    { nome: 'Acordos Comerciais', valor: -Number(c.acordos_comerciais), cor: '#A94A24', destino: '?grupo=acordos' },
    { nome: 'Promoção e Ativação', valor: -Number(c.promocao_ativacao), cor: '#D69A80', destino: '?grupo=promocao' },
    { nome: 'Compensações Operacionais', valor: -Number(c.compensacoes_operacionais), cor: '#D69A80', destino: '?grupo=compensacoes' },
    { nome: 'Receita líquida', valor: Number(c.receita_liquida), subtotal: true, cor: '#1D1B19' },
  ]
}

/** O eixo do componente Cascata vai de R$ 400 a 560 mi; fora disso (recorte regional) usa a ponte de eixo livre. */
function cabeNoEixoFixo(c: TotaisCascata): boolean {
  return Number(c.receita_bruta) <= 560e6 && Number(c.receita_liquida) >= 410e6
}

function PainelCliente({ c, base, aoFechar }: { c: ClienteGtn; base: 'rb' | 'rl'; aoFechar: () => void }) {
  const invest = c.cs + c.ga + c.ops
  const linhas: [string, number, boolean][] = [
    ['Receita bruta', c.receita_bruta, true], ['Política comercial', -c.politica, false], ['Acordos Comerciais', -c.cs, false],
    ['Promoção e Ativação', -c.ga, false], ['Compensações Operacionais', -c.ops, false], ['Receita líquida', c.receita_liquida, true],
  ]
  return (
    <PainelLateral aberto aoFechar={aoFechar} titulo={c.cliente} sub={`${c.codigo} · ${c.regiao} · ${PERIODO_ROTULO}`}
      rodape={<LinkAcento para={`/clientes/${c.codigo}`}>Abrir a ficha do cliente</LinkAcento>}>
      <div className="flex items-center gap-3"><SeloSegmento codigo={c.segmento} />
        <Dica texto={explicar('Investimento comercial', 'gtn-cliente')}><span className="text-[13px] text-tinta-2">Investimento comercial <b className="num text-tinta">{brl(invest)}</b> · <span className="num">{pct(invest / ((base === 'rb' ? c.receita_bruta : c.receita_liquida) || 1), 1)}</span> da receita {base === 'rb' ? 'bruta' : 'líquida'}</span></Dica>
      </div>
      <section aria-label="Cascata do cliente">
        <h3 className="mb-3 text-[14px]"><Termo contexto="gtn-cliente">Cascata do cliente</Termo></h3>
        <ul className="flex flex-col gap-2">
          {linhas.map(([nome, v, sub]) => (
            <li key={nome} className="grid grid-cols-[170px_1fr_90px] items-center gap-3 text-[13px]">
              <span className={sub ? 'font-semibold' : 'text-tinta-2'}><Termo contexto="gtn-cliente">{nome}</Termo></span>
              <span aria-hidden className="h-3 rounded-sm bg-superficie-2"><i className="block h-full rounded-sm" style={{ width: `${(Math.abs(v) / (c.receita_bruta || 1)) * 100}%`, background: sub ? '#1D1B19' : '#D69A80' }} /></span>
              <span className="num text-right">{v < 0 ? `−${brl(-v)}` : brl(v)}</span>
            </li>
          ))}
        </ul>
      </section>
    </PainelLateral>
  )
}

export default function CascataGtn() {
  const [params, setParams] = useSearchParams()
  const recorte = useRecorte()
  const cascata = useCascata()
  const kpis = useKpisDiretoria()
  const tipos = useTiposGtn()
  const orc = useOrcamentoGtn()
  const grupo = (params.get('grupo') as Grupo | null) ?? 'acordos'
  const tipo = params.get('tipo')
  const base = params.get('base') === 'rl' ? 'rl' : 'rb'
  const painel = params.get('painel')
  const clientes = useClientesGtn(tipo)

  function definir(chave: string, valor: string | null) {
    const p = new URLSearchParams(params)
    if (valor === null) p.delete(chave); else p.set(chave, valor)
    if (chave === 'grupo') p.delete('tipo')
    setParams(p, { replace: true })
  }

  const etapas = useMemo(() => (cascata.data ? etapasDe(cascata.data) : []), [cascata.data])
  const colunas = useMemo<Coluna<ClienteGtn>[]>(() => {
    const den = (c: ClienteGtn) => (base === 'rb' ? c.receita_bruta : c.receita_liquida) || 1
    const cols: Coluna<ClienteGtn>[] = [
      { id: 'cliente', header: 'Cliente', accessorFn: (c) => `${c.cliente} ${c.codigo}`, exportar: (c) => c.cliente,
        cell: ({ row: { original: c } }) => <span><b className="font-semibold">{c.cliente}</b><span className="num block text-[12px] text-tinta-3">{c.codigo} · {c.regiao}</span></span> },
      { id: 'rb', header: 'Receita bruta', accessorKey: 'receita_bruta', alinhar: 'direita', exportar: (c) => c.receita_bruta, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'pol', header: 'Política', accessorKey: 'politica', alinhar: 'direita', exportar: (c) => c.politica, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'cs', header: 'Acordos', accessorKey: 'cs', alinhar: 'direita', exportar: (c) => c.cs, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'ga', header: 'Promoção', accessorKey: 'ga', alinhar: 'direita', exportar: (c) => c.ga, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'ops', header: 'Compensações', accessorKey: 'ops', alinhar: 'direita', exportar: (c) => c.ops, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'rl', header: 'Receita líquida', accessorKey: 'receita_liquida', alinhar: 'direita', exportar: (c) => c.receita_liquida, cell: ({ getValue }) => <span className="whitespace-nowrap">{brl(getValue() as number)}</span> },
      { id: 'trade', header: base === 'rb' ? 'Trade % RB' : 'Trade % RL', accessorFn: (c) => (c.cs + c.ga + c.ops) / den(c), alinhar: 'direita',
        exportar: (c) => ((c.cs + c.ga + c.ops) / den(c)).toFixed(4), cell: ({ getValue }) => pct(getValue() as number, 1) },
    ]
    if (tipo) cols.splice(1, 0, { id: 'tipo', header: 'Tipo escolhido', accessorKey: 'valor_tipo', alinhar: 'direita', exportar: (c) => c.valor_tipo, cell: ({ getValue }) => <b>{brl(getValue() as number)}</b> })
    return cols
  }, [base, tipo])

  const erro = cascata.error ?? kpis.error ?? tipos.error ?? orc.error
  if (erro) return <Erro mensagem={(erro as Error).message} />
  if (cascata.isLoading || kpis.isLoading || tipos.isLoading || orc.isLoading) return <Carregando />
  if (!cascata.data || !kpis.data || !tipos.data || !orc.data) return <EstadoVazio titulo="Sem dados para o período" />
  const c = cascata.data
  const k = kpis.data
  if (Number(c.receita_bruta) === 0) return <EstadoVazio titulo="Nenhuma venda no período escolhido." />

  const invest = Number(k.investimento)
  const realizado: Record<Grupo, number> = { acordos: Number(c.acordos_comerciais), promocao: Number(c.promocao_ativacao), compensacoes: Number(c.compensacoes_operacionais) }
  const orcado: Record<Grupo, number> = { acordos: 0, promocao: 0, compensacoes: 0 }
  orc.data.forEach((o) => { orcado[o.grupo] += o.valor })
  const orcTotal = orcado.acordos + orcado.promocao + orcado.compensacoes
  const pctGrupo = GRUPOS.map((g) => ({ g, p: realizado[g] / (orcado[g] || 1) }))
  const maisAbaixo = [...pctGrupo].sort((a, b) => a.p - b.p)[0]
  const maxOrc = Math.max(...GRUPOS.map((g) => Math.max(orcado[g], realizado[g])), 1)
  const partCs = realizado.acordos / invest
  const tituloCascata = `Verbas consomem ${pct(k.trade_sobre_rb, 1)} da receita bruta; o grupo Acordos Comerciais leva ${partCs > 0.45 && partCs < 0.55 ? 'metade' : pct(partCs)} do investimento`
  const curto: Record<Grupo, string> = { acordos: 'Acordos Comerciais', promocao: 'Promoção e Ativação', compensacoes: 'Compensações Operacionais' }
  const tituloOrc = maisAbaixo.p < 1
    ? `Investimento em ${pct(k.pct_orcamento)} do orçamento; ${curto[maisAbaixo.g]} é o grupo mais abaixo do plano (${pct(maisAbaixo.p)})`
    : `Investimento em ${pct(k.pct_orcamento)} do orçamento; todos os grupos no plano ou acima`

  const doGrupo = tipos.data.filter((t) => t.grupo === grupo).sort((a, b) => b.liquido - a.liquido)
  const totalGrupo = soma(doGrupo, (t) => t.liquido)
  const denBase = Number(base === 'rb' ? c.receita_bruta : c.receita_liquida)
  const top2 = doGrupo.slice(0, 2)
  const tituloTipo = top2.length === 2
    ? `${top2[0].tipo_nome} e ${top2[1].tipo_nome} somam ${pct((top2[0].liquido + top2[1].liquido) / (totalGrupo || 1))} de ${NOME_GRUPO[grupo]}`
    : `Composição de ${NOME_GRUPO[grupo]}`
  const ds = tipos.data.find((t) => t.tipo_verba === 'DATA_SUBSCRIPTION')
  const somaGrupos = soma(tipos.data, (t) => t.liquido)
  const tipoSel = tipos.data.find((t) => t.tipo_verba === tipo)
  const clienteSel = clientes.data?.find((x) => x.codigo === painel)

  return (
    <>
      <Migalhas itens={[{ rotulo: 'Gross-to-Net', para: '/gtn/cascata' }, { rotulo: 'Cascata' }]} />
      <CabecalhoPagina titulo={recorte.regional ? `Cascata gross-to-net · ${recorte.rotulo}` : 'Cascata gross-to-net'}
        pergunta="Quanto da receita bruta vira receita líquida e onde o investimento comercial pesa mais?"
        extra={<p className="mt-1 text-[13px] text-tinta-3">{PERIODO_ROTULO}, último mês fechado · {recorte.rotulo}</p>} />

      <GradeKpis>
        <KpiCard rotulo="Investimento comercial" contexto="gtn" prefixo="R$" valor={`${milhoes(invest)} mi`}
          comparacao={<><span className="num">{pct(k.pct_orcamento)}</span> do orçamento de <span className="num">{brl(k.orcamento)}</span></>} />
        <KpiCard rotulo="Trade sobre receita líquida" contexto="gtn" valor={pct(k.trade_sobre_rl, 1)}
          comparacao={<>{Number(k.trade_sobre_rl) <= META_TRADE_RL ? <StatusBadge tom="ok" icone={Check} contexto="trade-rl">Dentro</StatusBadge> : <StatusBadge tom="atencao" contexto="trade-rl">Acima</StatusBadge>}meta <span className="num">{pct(META_TRADE_RL, 1)}</span></>} />
        <KpiCard rotulo="Trade sobre receita bruta" contexto="gtn" valor={pct(k.trade_sobre_rb, 1)} comparacao="Verbas dos três grupos ÷ receita bruta" />
        <KpiCard rotulo="Receita líquida" contexto="gtn" prefixo="R$" valor={`${milhoes(c.receita_liquida)} mi`}
          comparacao={<>de <span className="num">{brl(c.receita_bruta)}</span> de receita bruta</>} />
      </GradeKpis>

      <Cartao rotulo="Cascata gross-to-net">
        <CabecalhoCartao titulo={tituloCascata} dica={explicar('Cascata gross-to-net', 'gtn')} sub={`Gross-to-net, ${PERIODO_ROTULO.toLowerCase()}, R$ mi · clique num grupo de verba para detalhar abaixo`} />
        <VerComoTabela tabela={<TabelaSimples contexto="gtn-cascata" cabecalho={['Etapa', 'R$ mi']} linhas={etapas.map((e) => [e.nome, e.subtotal ? milhoes(e.valor) : `−${milhoes(-e.valor)}`])} />}>
          {cabeNoEixoFixo(c)
            ? <Cascata etapas={etapas} aoClicar={(e) => DESTINO[e.nome] && definir('grupo', DESTINO[e.nome])}
                rotulo={`Cascata: ${etapas.map((e) => `${e.nome} ${milhoes(Math.abs(e.valor))}`).join('; ')}, em R$ milhões.`} />
            : <Ponte etapas={etapas} aoClicar={(e) => DESTINO[e.nome] && definir('grupo', DESTINO[e.nome])}
                rotulo={`Cascata: ${etapas.map((e) => `${e.nome} ${brl(Math.abs(e.valor))}`).join('; ')}.`} />}
        </VerComoTabela>
        <Legenda itens={[{ cor: '#1D1B19', rotulo: 'Receita (subtotal)' }, { cor: '#B9B1A8', rotulo: 'Política comercial' }, { cor: '#A94A24', rotulo: 'Acordos Comerciais' }, { cor: '#D69A80', rotulo: 'Demais grupos de verba' }]} contexto="gtn-cascata" />
        <Dica texto={explicar('Eixo', 'gtn')}><p className="mt-1 text-[12px] text-tinta-3">{cabeNoEixoFixo(c) ? 'Eixo a partir de R$ 400 mi' : textoEixo(etapas)}</p></Dica>
      </Cartao>

      <section className="grid gap-5 xl:grid-cols-2">
        <Cartao rotulo="Orçamento contra realizado">
          <CabecalhoCartao titulo={tituloOrc} dica={explicar('Orçamento contra realizado', 'gtn')} sub={`Realizado na cascata contra o orçamento de ${PERIODO_ROTULO.toLowerCase()}`} />
          <VerComoTabela tabela={<TabelaSimples contexto="gtn" cabecalho={['Grupo', 'Realizado', 'Orçamento', '% do orçamento']}
            linhas={[...GRUPOS.map((g) => [NOME_GRUPO[g], brl(realizado[g]), brl(orcado[g]), pct(realizado[g] / (orcado[g] || 1), 1)]), ['Total', brl(invest), brl(orcTotal), pct(invest / (orcTotal || 1), 1)]]} />}>
            <ul className="flex flex-col gap-4">
              {GRUPOS.map((g) => (
                <li key={g}>
                  <button type="button" onClick={() => definir('grupo', g)} aria-pressed={grupo === g}
                    className="grid w-full grid-cols-[minmax(120px,190px)_1fr_56px] items-center gap-3 rounded-sm px-2 py-1 text-left hover:bg-superficie-2">
                    <span className={grupo === g ? 'font-semibold text-acento-forte' : 'font-medium'}><Termo contexto="gtn">{NOME_GRUPO[g]}</Termo></span>
                    <span role="img" aria-label={`${NOME_GRUPO[g]}: realizado ${brl(realizado[g])} de ${brl(orcado[g])} orçados`} className="relative h-5 rounded-sm bg-superficie-2">
                      <i className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${(realizado[g] / maxOrc) * 100}%`, background: COR_GRUPO[g] }} />
                      <i className="absolute -bottom-1 -top-1 w-0.5 bg-tinta" style={{ left: `${(orcado[g] / maxOrc) * 100}%` }} />
                    </span>
                    <Dica texto={explicar('% do orçamento', 'gtn')}><span className="num text-right text-[13px] font-semibold">{pct(realizado[g] / (orcado[g] || 1))}</span></Dica>
                  </button>
                  <Dica texto={explicar('Realizado', 'gtn')}><p className="num ml-2 mt-0.5 text-[12px] text-tinta-2">{brl(realizado[g])} de {brl(orcado[g])} orçados</p></Dica>
                </li>
              ))}
            </ul>
          </VerComoTabela>
          <Legenda itens={[{ cor: '#A94A24', rotulo: 'Realizado' }, { cor: '#1D1B19', rotulo: 'Traço: orçamento do período' }]} contexto="gtn" />
        </Cartao>

        <Cartao rotulo="Composição por tipo de verba">
          <CabecalhoCartao titulo={tituloTipo} dica={explicar('Composição por tipo de verba', 'gtn')} sub="Clique num tipo para ver os clientes na tabela abaixo" />
          <div className="mb-3 flex flex-wrap gap-2">
            {GRUPOS.map((g) => <Chip key={g} ativo={grupo === g} aoClicar={() => definir('grupo', g)}><Termo contexto="gtn">{NOME_GRUPO[g]}</Termo></Chip>)}
          </div>
          <VerComoTabela tabela={<TabelaSimples contexto="gtn" cabecalho={['Tipo', 'Na cascata', '% do grupo', base === 'rb' ? '% da RB' : '% da RL']}
            linhas={doGrupo.map((t) => [t.tipo_nome, brl(t.liquido), pct(t.liquido / (totalGrupo || 1)), pct(t.liquido / (denBase || 1), 2)])} />}>
            {doGrupo.length === 0 ? <EstadoVazio titulo="Nenhuma verba deste grupo no período." /> : (
              <ul className="flex flex-col gap-1">
                {doGrupo.map((t: TipoGtn) => (
                  <li key={t.tipo_verba}>
                    <LinhaBarra nome={<Termo contexto="gtn">{t.tipo_nome}</Termo>} ativo={tipo === t.tipo_verba} aoClicar={() => definir('tipo', tipo === t.tipo_verba ? null : t.tipo_verba)}
                      extra={<span className="flex flex-wrap items-center gap-1.5 text-[12px] text-tinta-3"><Dica texto={explicar('% do grupo', 'gtn')}><span className="num">{pct(t.liquido / (totalGrupo || 1))} do grupo · {pct(t.liquido / (denBase || 1), 2)} da {base === 'rb' ? 'RB' : 'RL'}</span></Dica>
                        {t.tipo_verba === 'DATA_SUBSCRIPTION' && <StatusBadge tom="atencao" contexto="gtn">Validar com Controller</StatusBadge>}</span>}
                      partes={[{ valor: t.liquido, cor: COR_GRUPO[grupo], nome: t.tipo_nome }]} maximo={doGrupo[0].liquido} valor={brl(t.liquido)}
                      rotulo={`${t.tipo_nome}: ${brl(t.liquido)}`} />
                  </li>
                ))}
              </ul>
            )}
          </VerComoTabela>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-tinta-2">
            <Termo contexto="gtn">Percentual sobre:</Termo>
            <Chip ativo={base === 'rb'} aoClicar={() => definir('base', null)}><Termo contexto="gtn">Receita bruta</Termo></Chip>
            <Chip ativo={base === 'rl'} aoClicar={() => definir('base', 'rl')}><Termo contexto="gtn">Receita líquida</Termo></Chip>
          </div>
        </Cartao>
      </section>

      <Cartao rotulo="Clientes">
        <CabecalhoCartao titulo={tipoSel ? `${clientes.data?.length ?? ''} clientes receberam ${tipoSel.tipo_nome} no período` : 'Cascata por cliente'}
          dica={explicar(tipoSel ? 'Clientes do tipo' : 'Cascata por cliente', 'gtn')}
          sub={tipoSel ? 'Filtrado pelo tipo escolhido; clique numa linha para ver a cascata do cliente' : 'Receita, verbas por grupo e receita líquida de cada cliente; clique numa linha para ver a cascata dele'}
          acao={tipo ? <button type="button" className="link-acento" onClick={() => definir('tipo', null)}>Limpar tipo</button> : undefined} />
        {clientes.error ? <Erro mensagem={(clientes.error as Error).message} /> : !clientes.data ? <Carregando /> : (
          <TabelaDados dados={clientes.data} colunas={colunas} contexto="gtn-cliente" rotulo="Cascata por cliente" arquivo="gtn-clientes" placeholderBusca="Buscar cliente ou código"
            ordemInicial={[{ id: tipo ? 'tipo' : 'rb', desc: true }]} aoClicarLinha={(x) => definir('painel', x.codigo)}
            vazio={<EstadoVazio titulo="Nenhuma venda no período escolhido." />} />
        )}
      </Cartao>

      <ComoCalculamos>
        <p>Receita líquida = bruta − política − grupos de verba: {milhoes(c.receita_bruta)} − {milhoes(c.politica)} − {milhoes(c.acordos_comerciais)} − {milhoes(c.promocao_ativacao)} − {milhoes(c.compensacoes_operacionais)} = {milhoes(c.receita_liquida)} (R$ mi).</p>
        <p>Verba entra pela competência (mês do fato gerador): concedido − expirado (inclui saldo de contrato vencido) − ajustes − devolução de prebate (clawback). Os tipos somam {brl(somaGrupos)}, igual ao investimento da cascata.</p>
        <p>Trade sobre receita líquida = {milhoes(invest)} ÷ {milhoes(c.receita_liquida)} = {pct(k.trade_sobre_rl, 1)}; sobre a bruta = {pct(k.trade_sobre_rb, 1)}. Orçamento: {brl(orcTotal)} no período.</p>
        <p>A provisão estimada da campanha em curso (4º tri) fica fora desta cascata e aparece na tela de Provisões. Reversões entram no mês de origem da verba; a leitura alternativa (mês em que acontecem, CPC 47 itens 87 a 90) está anotada na tela de Reversões.</p>
        {ds && <p>Compra de dados de venda ({brl(ds.liquido)}) segue como redução de receita. Se o Controller concluir que é serviço distinto a valor justo, vira despesa: Promoção e Ativação {milhoes(realizado.promocao)} → {milhoes(realizado.promocao - ds.liquido)} e receita líquida {milhoes(c.receita_liquida)} → {milhoes(Number(c.receita_liquida) + ds.liquido)} (R$ mi).</p>}
      </ComoCalculamos>
      <AvisosTributarios />
      <Nota>Receita bruta gerencial (litros × preço de lista), antes de impostos; não é a receita líquida contábil.</Nota>

      {clienteSel && <PainelCliente c={clienteSel} base={base} aoFechar={() => definir('painel', null)} />}
    </>
  )
}
