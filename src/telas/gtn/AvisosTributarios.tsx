/**
 * Sinalizações tributárias e contábeis da sessão: avisos curtos com fonte, sem cálculo
 * de imposto. Ficam recolhidos, como pede o princípio "simplicidade na tela".
 */
import type { ReactNode } from 'react'
import { ComoCalculamos } from '@/componentes/base'

function Fonte({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-tinta">{children}</a>
}

export function AvisosTributarios() {
  return (
    <ComoCalculamos titulo="Pontos para validar com o tributário e o Controller">
      <p><b>Nota de crédito como saída única.</b> Toda verba sai por nota de crédito emitida por Operações sobre o agreement do ERP. O tratamento da NC na base de ICMS, IPI e PIS/COFINS depende de o desconto ser incondicional (na nota, sem evento futuro) ou condicionado a meta (rebate, prebate, Co-Op por contrato), que tende a integrar a base. Fonte: LC 87/1996, art. 13, § 1º, II, "a"; Leis 10.637/2002 e 10.833/2003, art. 1º, § 3º, V, "a".</p>
      <p><b>CBS e IBS.</b> Na LC 214/2025, art. 12, o desconto incondicional fica fora da base só se constar do documento fiscal; o condicional integra. Fonte: <Fonte href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm">LC 214/2025 no Planalto</Fonte> (confirmar a redação vigente).</p>
      <p><b>Co-Op, Display e Compra de dados de venda.</b> Mesmo saindo por NC, só deixam de ser redução de receita se forem serviço distinto a valor justo (CPC 47, itens 70 a 72). Fonte: <Fonte href="https://www.cpc.org.br">CPC 47</Fonte>.</p>
      <p><b>Contraprestação variável.</b> Rebate por meta é provisionado só até o valor com alta probabilidade de não reverter (CPC 47, itens 50 a 59); por isso a provisão usa apenas os clientes que projetam bater a meta.</p>
      <p>O portal não calcula imposto; estes pontos são alertas para validar com o tributário.</p>
    </ComoCalculamos>
  )
}
