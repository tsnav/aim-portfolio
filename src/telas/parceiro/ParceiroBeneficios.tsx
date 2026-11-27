/** Portal do Parceiro · Meus benefícios (6.22): "O que tenho a receber e quando?". A saída é sempre o crédito (nota de crédito). */
import { BarraComMarcos, BotaoLink, Carregando, EstadoVazio, StatusBadge, TabelaSimples, VerComoTabela, type Tom } from '@/componentes/base'
import {
  ACAO_EM_ANDAMENTO, NOME_PARCEIRO, SITUACAO_SIMPLES, atingimentoExibido, beneficioDoContrato, comprovacaoContrato, mesesDeValidade,
  numeroAcao, numeroSolicitacao, pendentesDeEvidencia, statusSolicitacaoParceiro, useParceiro, type DadosParceiro, type MeuContrato,
} from '@/dados/portal'
import { brl, brlCheio, data, litros, mesAno, pct, plural } from '@/lib/formato'
import { HOJE } from '@/lib/datas'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { ErroPortal } from './ErroPortal'

/** Dicas do Portal do Cliente: "parceiro" nos cartões, "parceiro-contrato" no contrato e "parceiro-lista" nos selos da lista. */
const CTX = 'parceiro'
const CTX_CONTRATO = 'parceiro-contrato'
const CTX_LISTA = 'parceiro-lista'
const CTX_SOLICITACAO = 'parceiro-solicitacao'

/** `contexto`: onde o selo busca a dica (as solicitações usam os mesmos selos da tela Minhas solicitações). */
interface Linha { chave: string; nome: string; referencia?: string; valor: number; situacao: string; tom: Tom; quando: string; enviar?: string; contexto?: string }

/** "3º trimestre de 2026" a partir de "2026T3". */
function nomeTrimestre(t: string): string {
  return `${t.slice(-1)}º trimestre de ${t.slice(0, 4)}`
}

/** Código do item da nota: ação (AC) ou solicitação (CLM), no formato do portal. */
function referenciaItem(codigo: string): string {
  return codigo.startsWith('CLM') ? numeroSolicitacao(codigo) : numeroAcao(codigo)
}

function linhasDe(d: DadosParceiro, tipo: (c: string) => string): Linha[] {
  const pend = pendentesDeEvidencia(d)
  const pendentes = new Set(pend.map((p) => p.acao.codigo))
  return [
    ...pend.map((p) => ({ chave: p.acao.codigo, nome: tipo(p.acao.tipo_verba), referencia: numeroAcao(p.acao.codigo), valor: Number(p.acao.valor), situacao: 'Aguardando sua evidência', tom: 'atencao' as Tom, quando: `envie até ${data(p.acao.fim)}`, enviar: p.acao.codigo })),
    ...d.acoes.filter((a) => ACAO_EM_ANDAMENTO.includes(a.status) && !pendentes.has(a.codigo)).map((a) => ({
      chave: a.codigo, nome: tipo(a.tipo_verba), referencia: numeroAcao(a.codigo), valor: Number(a.valor), situacao: SITUACAO_SIMPLES[a.status] ?? 'Em andamento',
      tom: 'info' as Tom, quando: `ação de ${data(a.inicio)} a ${data(a.fim)}`,
    })),
    ...d.solicitacoes.filter((s) => s.status !== 'nc_emitida').slice(0, 3).map((s) => {
      const st = statusSolicitacaoParceiro(s.status)
      return { chave: s.codigo, nome: tipo(s.tipo_verba), referencia: numeroSolicitacao(s.codigo), valor: Number(s.valor_aceito || s.valor_solicitado), situacao: st.rotulo, tom: st.tom, contexto: CTX_SOLICITACAO,
        quando: s.valor_aceito ? `aceito ${brl(s.valor_aceito)} de ${brl(s.valor_solicitado)}` : `pedido em ${data(s.aberto_em)}` }
    }),
    ...d.beneficios.filter((b) => b.validade >= HOJE && (Number(b.disponivel) > 0 || Number(b.comprometido) > 0)).map((b) => {
      const disp = Number(b.disponivel) > 0
      const partes = disp
        ? [`${brlCheio(b.disponivel)} disponíveis de ${brlCheio(b.valor)}`, Number(b.comprometido) > 0 ? `${brlCheio(b.comprometido)} em uso` : '', `use até ${data(b.validade)}`]
        : [`${brlCheio(b.comprometido)} em uso de ${brlCheio(b.valor)}`]
      return { chave: b.codigo, nome: `${tipo(b.tipo_verba)}, ${mesAno(b.competencia)}`, valor: disp ? Number(b.disponivel) : Number(b.comprometido),
        situacao: disp ? 'Disponível' : 'Em uso', tom: (disp ? 'ok' : 'info') as Tom, quando: partes.filter(Boolean).join('; ') }
    }),
    // crédito emitido: cada nota de crédito com o número, no lugar de "pago"
    ...d.notas.slice(0, 6).map((n) => ({ chave: n.numero, nome: `${tipo(n.tipo_verba)}, ${mesAno(n.competencia)}`, referencia: `${referenciaItem(n.item)} · nota de crédito ${n.numero}`,
      valor: Number(n.valor), situacao: 'Crédito emitido', tom: 'neutro' as Tom, quando: `emitido em ${data(n.emissao)}` })),
    ...d.maquinaMes.slice(-3).reverse().map((m) => ({ chave: m.mes, nome: `Máquina tintométrica, ${mesAno(m.mes)}`, valor: Number(m.valor_pago_industria), situacao: Number(m.valor_pago_industria) > 0 ? 'Reembolso do aluguel' : 'Sem reembolso do aluguel (compra abaixo de 80% da meta)', tom: (Number(m.valor_pago_industria) > 0 ? 'ok' : 'neutro') as Tom, quando: `${Math.round(atingimentoExibido(m.atingimento) * 100)}% da meta` })),
  ]
}

/** Contrato de marketing e imagem: saldo do trimestre batido, prazo de uso e o que comprovar; trimestre em apuração. */
function Contrato({ d }: { d: DadosParceiro }) {
  const comSaldo = d.contratos.filter((c) => c.status === 'disponivel')
  const emApuracao = d.contratos.find((c) => c.status === 'em_apuracao')
  if (comSaldo.length === 0 && !emApuracao) return null
  const comprovar = comprovacaoContrato(d)
  return (
    <section aria-label="Apoio de marketing e imagem" className="flex flex-col gap-4 rounded-lg bg-superficie p-5 shadow-cartao md:p-6">
      <div>
        <h2 className="text-[17px] font-semibold"><Termo contexto={CTX}>Seu apoio de marketing e imagem</Termo></h2>
        <p className="mt-1 text-[14px] text-tinta-2">Pelo seu contrato, quando você bate a meta do trimestre, uma parte do que comprou vira saldo para divulgação e exposição na loja.</p>
      </div>
      {comSaldo.map((c) => <SaldoContrato key={c.trimestre} c={c} d={d} />)}
      {emApuracao && (
        <div className="flex flex-col gap-2 rounded-md bg-superficie-2 p-4">
          <h3 className="text-[15px] font-semibold"><Termo dica={explicar('Trimestre em andamento', CTX_CONTRATO) ?? false}>{nomeTrimestre(emApuracao.trimestre)}, em andamento</Termo></h3>
          <p className="text-[14px]">Você comprou <b className="num">{litros(emApuracao.realizado_litros)}</b> de <b className="num">{litros(emApuracao.meta_litros)}</b> ({pct(Number(emApuracao.realizado_litros) / Number(emApuracao.meta_litros))}). Batendo a meta até {data(emApuracao.fim)}, <Dica texto={explicar('Percentual do contrato', CTX_CONTRATO)}><b className="num">{pct(emApuracao.pct)}</b></Dica> do que comprou no trimestre vira saldo de marketing e imagem.</p>
          <VerComoTabela rotulo="barra" tabela={<TabelaSimples contexto={CTX_CONTRATO} cabecalho={['Contrato', 'Litros']} linhas={[
            ['Você já comprou', litros(emApuracao.realizado_litros)], ['Meta do trimestre', litros(emApuracao.meta_litros)],
            ['Faltam', litros(Math.max(0, Number(emApuracao.meta_litros) - Number(emApuracao.realizado_litros)))]]} />}>
            <BarraComMarcos valor={Number(emApuracao.realizado_litros)} maximo={Number(emApuracao.meta_litros) * 1.1} rotulo={`${litros(emApuracao.realizado_litros)} de ${litros(emApuracao.meta_litros)}`} marcos={[{ valor: Number(emApuracao.meta_litros), rotulo: 'meta' }]} />
          </VerComoTabela>
        </div>
      )}
      {comprovar.length > 0 && <p className="text-[13px] text-tinta-2">Para virar crédito, cada ação com esse saldo precisa ser comprovada por você: {comprovar.join(', ').toLowerCase()}.</p>}
    </section>
  )
}

function SaldoContrato({ c, d }: { c: MeuContrato; d: DadosParceiro }) {
  const b = beneficioDoContrato(d, c)
  const disponivel = b ? Number(b.disponivel) : Number(c.saldo)
  const usado = Number(c.saldo) - disponivel
  const meses = mesesDeValidade(c)
  return (
    <div className="flex flex-col gap-3 rounded-md bg-acento-suave p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold"><Termo dica={explicar('Saldo do trimestre', CTX_CONTRATO) ?? false}>Saldo do {nomeTrimestre(c.trimestre)}</Termo></h3>
        <StatusBadge tom="ok" dica={explicar('Use até', CTX)}>Use até {data(c.validade)}</StatusBadge>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
        <Dica texto={explicar('Saldo', CTX_CONTRATO)}><p className="text-[13px] text-tinta-2">Saldo <b className="num block text-[20px] text-tinta">{brlCheio(c.saldo)}</b></p></Dica>
        <Dica texto={explicar('Em uso ou creditado', CTX_CONTRATO)}><p className="text-[13px] text-tinta-2">Em uso ou creditado <b className="num block text-[20px] text-tinta">{brlCheio(usado)}</b></p></Dica>
        <Dica texto={explicar('Disponível', CTX_CONTRATO)}><p className="text-[13px] text-tinta-2">Disponível <b className="num block text-[20px] text-tinta">{brlCheio(disponivel)}</b></p></Dica>
      </div>
      <p className="text-[14px]">Você bateu a meta ({litros(c.realizado_litros)} de {litros(c.meta_litros)}) e {pct(c.pct)} do que comprou virou saldo. O prazo é de {plural(meses, 'mês', 'meses')} depois do fim do trimestre: combine a ação com seu vendedor e envie a comprovação até {data(c.validade)}. O que não for usado até lá vence.</p>
    </div>
  )
}

export default function ParceiroBeneficios() {
  const q = useParceiro()
  if (q.error) return <ErroPortal mensagem="Não conseguimos carregar seus dados agora." aoTentar={() => q.refetch()} />
  if (!q.data) return <Carregando texto="Carregando seus dados" />
  const d = q.data
  const tipo = (c: string) => NOME_PARCEIRO[c] ?? d.tipos.find((t) => t.codigo === c)?.nome ?? c
  const disponivel = d.beneficios.filter((b) => b.validade >= HOJE).reduce((s, b) => s + Number(b.disponivel), 0)
  const emUso = d.beneficios.filter((b) => b.validade >= HOJE).reduce((s, b) => s + Number(b.comprometido), 0)
  // ano corrente derivado de HOJE: notas de crédito emitidas no ano e reembolso da máquina
  const ano = HOJE.slice(0, 4)
  const inicioAno = `${ano}-01-01`
  const creditoAno = d.notas.filter((n) => n.emissao >= inicioAno).reduce((s, n) => s + Number(n.valor), 0)
    + d.maquinaMes.filter((m) => m.mes >= inicioAno).reduce((s, m) => s + Number(m.valor_pago_industria), 0)
  const linhas = linhasDe(d, tipo)

  return (
    <>
      <div><h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">Meus benefícios</h1><p className="mt-1 text-tinta-2">O que você tem a receber e quando.</p></div>
      <div className="grid gap-4 sm:grid-cols-3">
        {([['Disponível', disponivel, 'combine o uso com seu vendedor', 'Disponível'], ['Em uso', emUso, 'em ações em andamento', 'Em uso'], [`Crédito emitido em ${ano}`, creditoAno, 'notas de crédito e reembolso da máquina', 'Crédito emitido no ano']] as const).map(([r, v, t, chave]) => (
          <section key={r} aria-label={r} className="rounded-lg bg-superficie p-5 shadow-cartao">
            <h2 className="text-[14px] font-semibold text-tinta-2"><Termo dica={explicar(chave, CTX) ?? false}>{r}</Termo></h2><Dica texto={explicar(chave, CTX)}><p className="num mt-1 text-[28px] font-semibold">{brl(v)}</p></Dica><p className="text-[13px] text-tinta-2">{t}</p>
          </section>
        ))}
      </div>
      <Contrato d={d} />
      <section aria-label="Lista de benefícios" className="rounded-lg bg-superficie p-2 shadow-cartao md:p-4">
        {linhas.length === 0 ? <EstadoVazio titulo="Você ainda não tem benefícios." texto="Eles aparecem aqui depois que o trimestre é apurado." /> : (
          <ul className="flex flex-col divide-y divide-linha">
            {linhas.map((l) => (
              /* celular: título, depois selo e valor numa linha própria (nada de palavra isolada por linha); sm+: tudo na mesma linha */
              <li key={l.chave} className="flex flex-col gap-2 px-2 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <span className="min-w-0 sm:flex-1"><b className="block">{l.nome}</b>{l.referencia && <span className="num block text-[12px] text-tinta-3">{l.referencia}</span>}<span className="text-[13px] text-tinta-2">{l.quando}</span></span>
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:contents">
                  <StatusBadge tom={l.tom} contexto={l.contexto ?? CTX_LISTA}>{l.situacao}</StatusBadge>
                  <b className="num whitespace-nowrap text-right sm:w-24">{brl(l.valor)}</b>
                </span>
                {l.enviar && <span><BotaoLink para={`/parceiro/evidencias/enviar?acao=${l.enviar}`} variante="primario">Enviar comprovante</BotaoLink></span>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-[12px] text-tinta-3">O crédito sai como nota de crédito, abatida nas suas próximas compras. Os bônus de volume aparecem aqui depois que o trimestre é apurado.</p>
    </>
  )
}
