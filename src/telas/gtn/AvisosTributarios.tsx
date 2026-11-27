/**
 * Sinalizações tributárias e contábeis da sessão: avisos curtos com fonte, sem cálculo
 * de imposto. Ficam recolhidos, como pede o princípio "simplicidade na tela".
 */
import type { ReactNode } from 'react'
import { ComoCalculamos } from '@/componentes/base'
import { EN, tr } from '@/lib/idioma'

function Fonte({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2 hover:text-tinta">{children}</a>
}

export function AvisosTributarios() {
  return (
    <ComoCalculamos titulo={tr('Pontos para validar com o tributário e o Controller', 'Points to validate with Tax and the Controller')}>
      {EN ? <>
      <p><b>Credit note as the single payout.</b> Every allowance is paid by a credit note issued by Operations against the ERP agreement. How the credit note affects the ICMS (state VAT), IPI (federal excise tax) and PIS/COFINS (federal contributions on revenue) base depends on whether the discount is unconditional (on the invoice, with no future event) or conditional on a target (rebate, prebate, contract Co-Op), which tends to be part of the base. Source: LC 87/1996, art. 13, § 1, II, "a"; Laws 10,637/2002 and 10,833/2003, art. 1, § 3, V, "a".</p>
      <p><b>CBS and IBS (the new consumption taxes from the tax reform).</b> Under LC 214/2025, art. 12, an unconditional discount stays out of the base only if it is stated on the tax document; a conditional one is part of the base. Source: <Fonte href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm">LC 214/2025 on Planalto</Fonte> (confirm the current wording).</p>
      <p><b>Co-Op, Display and Data Subscription.</b> Even when paid by credit note, they stop being a revenue reduction only if they are a distinct service at fair value (CPC 47, the Brazilian standard equivalent to IFRS 15, items 70 to 72). Source: <Fonte href="https://www.cpc.org.br">CPC 47</Fonte>.</p>
      <p><b>Variable consideration.</b> A target-based rebate is accrued only up to the amount that is highly probable not to reverse (CPC 47 / IFRS 15, items 50 to 59); that is why the accrual uses only customers projected to hit the target.</p>
      <p>The portal does not calculate taxes; these points are flags to validate with Tax.</p>
      </> : <>
      <p><b>Nota de crédito como saída única.</b> Toda verba sai por nota de crédito emitida por Operações sobre o agreement do ERP. O tratamento da NC na base de ICMS, IPI e PIS/COFINS depende de o desconto ser incondicional (na nota, sem evento futuro) ou condicionado a meta (rebate, prebate, Co-Op por contrato), que tende a integrar a base. Fonte: LC 87/1996, art. 13, § 1º, II, "a"; Leis 10.637/2002 e 10.833/2003, art. 1º, § 3º, V, "a".</p>
      <p><b>CBS e IBS.</b> Na LC 214/2025, art. 12, o desconto incondicional fica fora da base só se constar do documento fiscal; o condicional integra. Fonte: <Fonte href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm">LC 214/2025 no Planalto</Fonte> (confirmar a redação vigente).</p>
      <p><b>Co-Op, Display e Compra de dados de venda.</b> Mesmo saindo por NC, só deixam de ser redução de receita se forem serviço distinto a valor justo (CPC 47, itens 70 a 72). Fonte: <Fonte href="https://www.cpc.org.br">CPC 47</Fonte>.</p>
      <p><b>Contraprestação variável.</b> Rebate por meta é provisionado só até o valor com alta probabilidade de não reverter (CPC 47, itens 50 a 59); por isso a provisão usa apenas os clientes que projetam bater a meta.</p>
      <p>O portal não calcula imposto; estes pontos são alertas para validar com o tributário.</p>
      </>}
    </ComoCalculamos>
  )
}
