/** Portal do Parceiro · Minhas metas (6.21): nível, indicadores do trimestre e campanha, em litros e linguagem simples. */
import { Check, Clock } from 'lucide-react'
import { BarraComMarcos, Carregando, ComoCalculamos, SeloSegmento, StatusBadge, TabelaSimples, VerComoTabela } from '@/componentes/base'
import { NOME_INDICADOR, referenciaPontualidade, subidaParceiro, useParceiro } from '@/dados/portal'
import { data, inteiroBR, litros, mesExtenso, pct, plural } from '@/lib/formato'
import { HOJE, diasEntre, inicioDoMes } from '@/lib/datas'
import { Dica, Termo } from '@/componentes/Dica'
import { explicar } from '@/lib/glossario'
import { ErroPortal } from './ErroPortal'

function semanasRestantes(n: number): string {
  return n <= 0 ? 'menos de 1 semana' : plural(n, 'semana restante', 'semanas restantes')
}

/** Dicas do Portal do Cliente: contexto "parceiro" e subcontextos para tabelas de nível e campanha. */
const CTX = 'parceiro'
const dicaParceiro = (chave: string, ctx = CTX) => explicar(chave, ctx)

export default function ParceiroMetas() {
  const q = useParceiro()
  if (q.error) return <ErroPortal mensagem="Não conseguimos carregar seus dados agora." aoTentar={() => q.refetch()} />
  if (!q.data) return <Carregando texto="Carregando seus dados" />
  const d = q.data
  const s = d.segmento
  const sub = subidaParceiro(d)
  const ultimoTri = d.indicadores.reduce((m, i) => (i.trimestre > m ? i.trimestre : m), '')
  const ind = d.indicadores.filter((i) => i.trimestre === ultimoTri)
  const pol = d.politica[0]
  const camp = d.campanhas.find((c) => c.status === 'ativa')
  // mês corrente e os 3 meses fechados da média móvel, derivados de HOJE
  const mesAtual = mesExtenso(HOJE)
  const [m3, m2, m1] = [inicioDoMes(HOJE, -3), inicioDoMes(HOJE, -2), inicioDoMes(HOJE, -1)]
  const v = (mes: string) => Number(d.volumes.find((x) => x.mes === mes)?.litros ?? 0)

  return (
    <>
      <div><h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em]">Minhas metas</h1><p className="mt-1 text-tinta-2">Quanto você ganha e o que falta para ganhar mais.</p></div>

      <section aria-label="Seu nível" className="rounded-lg bg-superficie p-5 shadow-cartao md:p-6">
        <div className="flex items-center gap-3"><h2 className="text-[15px] font-semibold text-tinta-2"><Termo contexto={CTX}>Seu nível</Termo></h2><Dica texto={dicaParceiro('Selo do nível')}><span><SeloSegmento codigo={s?.segmento} grande /></span></Dica></div>
        {sub && s ? (
          <>
            <p className="mt-3 text-[17px]">Para virar <b>{s.proximo_nome}</b> no próximo fechamento, compre <Dica texto={dicaParceiro('Compre para subir')}><b className="num">{litros(sub.necessario)}</b></Dica> ou mais em {mesAtual}.</p>
            <VerComoTabela rotulo="barra" tabela={<TabelaSimples contexto="parceiro-nivel" cabecalho={[`Compras em ${mesAtual}`, 'Litros']} linhas={[
              ['Você já comprou', litros(sub.comprado)], [`Para virar ${s.proximo_nome}`, litros(sub.necessario)], ['Faltam', litros(sub.faltam)]]} />}>
              <BarraComMarcos valor={sub.comprado} maximo={sub.necessario * 1.05} rotulo={`${litros(sub.comprado)} de ${litros(sub.necessario)}`} marcos={[{ valor: sub.necessario, rotulo: inteiroBR(sub.necessario) }]} escala={['0', '', `${inteiroBR(sub.necessario)} L`]} />
            </VerComoTabela>
            <Dica texto={dicaParceiro('Vantagens do próximo nível')}><p className="mt-2 text-[14px]">Faltam <b className="num">{litros(sub.faltam)}</b> este mês. No {s.proximo_nome} você ganha mais desconto ({pct(s.desconto_base_proximo, 1)} de base, hoje {pct(s.desconto_base, 1)}), mais bônus nas campanhas ({String(s.multiplicador_proximo).replace('.', ',')}x) e prazo de pagamento de {s.prazo_dias} para {s.prazo_proximo} dias.</p></Dica>
            <div className="mt-4">
              <ComoCalculamos titulo="Como funciona">
                <p>Seu nível usa a média dos últimos 3 meses: ({inteiroBR(v(m3))} + {inteiroBR(v(m2))} + {inteiroBR(v(m1))}) ÷ 3 = {litros(s.mm3)}.</p>
                <p>Para {s.proximo_nome}, a média precisa passar de {inteiroBR(Number(s.piso_proximo) - 1)} L: {inteiroBR(v(m2))} + {inteiroBR(v(m1))} + {mesAtual} &gt; {inteiroBR(3 * (Number(s.piso_proximo) - 1))} → {mesAtual} ≥ {litros(sub.necessario)}.</p>
              </ComoCalculamos>
            </div>
          </>
        ) : <p className="mt-3 text-[15px]">Você está no nível mais alto da régua.</p>}
      </section>

      <section aria-label="Seus indicadores" className="rounded-lg bg-superficie p-5 shadow-cartao md:p-6">
        <h2 className="text-[15px] font-semibold text-tinta-2"><Termo dica={dicaParceiro('Seus indicadores') ?? false}>Seus {ind.length} indicadores{ultimoTri ? ` do ${ultimoTri.slice(-1)}º trimestre de ${ultimoTri.slice(0, 4)}` : ''}</Termo></h2>
        <ul className="mt-3 flex flex-col divide-y divide-linha">
          {ind.map((i) => (
            <li key={i.codigo} className="flex items-center justify-between gap-3 py-3">
              <span><b><Termo contexto={CTX}>{NOME_INDICADOR[i.codigo] ?? i.nome}</Termo></b><span className="block text-[12px] text-tinta-3">meta {i.meta}{i.codigo === 'PONTUALIDADE' ? `; pela base do financeiro, ${referenciaPontualidade(i.trimestre)}` : ''}</span></span>
              <span className="flex items-center gap-3">{i.atingido ? <StatusBadge tom="ok" icone={Check} contexto={CTX}>Atingido</StatusBadge> : <StatusBadge tom="atencao" icone={Clock} contexto={CTX}>Ainda não</StatusBadge>}<Dica texto={dicaParceiro('Desconto do indicador')}><b className="num w-12 text-right">+{pct(i.desconto, 1)}</b></Dica></span>
            </li>
          ))}
        </ul>
        {pol && <Dica texto={dicaParceiro('Seu desconto hoje')}><p className="mt-3 rounded-md bg-acento-suave p-3 text-[15px]">Seu desconto hoje: <b className="num">{pct(pol.desconto_total, 1)}</b> ({pct(pol.desconto_base, 1)} do nível + {pct(pol.desconto_extras, 1)} dos indicadores).</p></Dica>}
      </section>

      {camp && (
        <section aria-label="Campanha" className="rounded-lg bg-superficie p-5 shadow-cartao md:p-6">
          <h2 className="text-[15px] font-semibold text-tinta-2"><Termo dica={dicaParceiro('Campanha') ?? false}>{camp.nome} · até {data(camp.fim)}</Termo></h2>
          <p className="mt-2 text-[16px]">Compre <b className="num">{litros(camp.meta_litros)}</b> de linhas Premium da Veltra no trimestre e ganhe <Dica texto={dicaParceiro('De volta')}><b className="num">{pct(camp.taxa_efetiva, 1)}</b></Dica> de volta sobre o que comprou.</p>
          <VerComoTabela rotulo="barra" tabela={<TabelaSimples contexto="parceiro-campanha" cabecalho={['Campanha', 'Litros']} linhas={[
            ['Você já comprou', litros(camp.realizado_litros)], ['Meta do trimestre', litros(camp.meta_litros)], ['Faltam', litros(Math.max(0, Number(camp.meta_litros) - Number(camp.realizado_litros)))]]} />}>
            <BarraComMarcos valor={Number(camp.realizado_litros)} maximo={Number(camp.meta_litros) * 1.1} rotulo={`${litros(camp.realizado_litros)} de ${litros(camp.meta_litros)}`} marcos={[{ valor: Number(camp.meta_litros), rotulo: 'meta' }]} />
          </VerComoTabela>
          <div className="mt-2 grid gap-3 text-[14px] sm:grid-cols-3">
            <Dica texto={dicaParceiro('Já comprou', 'parceiro-campanha')}><p>Já comprou <b className="num block text-[20px]">{litros(camp.realizado_litros)}</b></p></Dica>
            <Dica texto={dicaParceiro('Faltam', 'parceiro-campanha')}><p>Faltam <b className="num block text-[20px]">{litros(Math.max(0, Number(camp.meta_litros) - Number(camp.realizado_litros)))}</b></p></Dica>
            <Dica texto={dicaParceiro('Prazo', 'parceiro-campanha')}><p><Clock aria-hidden className="mr-1 inline h-3.5 w-3.5" />Prazo <b className="num block text-[20px]">{semanasRestantes(Math.floor(diasEntre(HOJE, camp.fim) / 7))}</b></p></Dica>
          </div>
        </section>
      )}
    </>
  )
}
