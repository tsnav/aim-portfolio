/**
 * Próxima melhor ação de um cliente (ficha C4): as 10 regras do Copiloto, ordenadas pelo valor em jogo.
 * Vai no lugar do texto fixo do Cartão "Próxima melhor ação" do Cliente 360 (o cartão e o título ficam na ficha).
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Carregando, ComoCalculamos, Erro, StatusBadge } from '@/componentes/base'
import { useConsulta } from '@/dados/consulta'
import { brl } from '@/lib/formato'
import { itensProximaAcao } from './regrasProximaAcao'
import { usePodeAbrir } from '@/lib/acesso'
import { tr } from '@/lib/idioma'

const MOSTRAR = 3

export function ProximaMelhorAcao({ clienteId, codigo }: { clienteId: number; codigo: string }) {
  const q = useConsulta(['copiloto-proxima-acao', clienteId], () => itensProximaAcao(clienteId))
  const [todas, setTodas] = useState(false)
  const podeAbrir = usePodeAbrir()
  if (q.error) return <Erro mensagem={(q.error as Error).message} />
  if (q.isLoading || !q.data) return <Carregando texto={tr('Avaliando as regras da próxima melhor ação', 'Checking the next best action rules')} />
  if (q.data.length === 0) {
    return <p className="text-[15px] leading-relaxed" data-proxima-acao={codigo}>{tr('Sem ação urgente. Acompanhe a campanha ativa e as evidências em andamento.', 'Nothing urgent. Keep an eye on the active campaign and the proof of execution in progress.')}</p>
  }
  const lista = todas ? q.data : q.data.slice(0, MOSTRAR)
  return (
    <div data-proxima-acao={codigo}>
      <ol className="flex flex-col gap-3">
        {lista.map((i, n) => (
          <li key={`${i.regra}-${n}`} className="rounded-md bg-superficie-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num text-[12px] font-semibold text-tinta-3">{n + 1}</span>
              <StatusBadge tom={n === 0 ? 'acento' : 'neutro'}>{i.nome}</StatusBadge>
              <span className="ml-auto text-[12px] text-tinta-2">{i.valor !== null ? <>{tr('em jogo', 'at stake')} <b className="num text-tinta">{brl(i.valor)}</b></> : tr('sem valor estimado', 'no estimated value')}</span>
            </div>
            <p className="mt-2 text-[14px] leading-relaxed">
              {podeAbrir(i.link) ? <>
                <Link to={i.link} className="underline underline-offset-[3px] hover:text-acento">{i.texto}</Link>
                <ArrowUpRight aria-hidden className="ml-1 inline h-3.5 w-3.5 text-tinta-3" />
              </> : i.texto}
            </p>
            <div className="mt-2"><ComoCalculamos titulo={tr('Por que esta sugestão?', 'Why this suggestion?')}><p>{i.regra}: {i.porque}</p></ComoCalculamos></div>
          </li>
        ))}
      </ol>
      {q.data.length > MOSTRAR && (
        <button type="button" className="link-acento mt-3" aria-expanded={todas} onClick={() => setTodas((v) => !v)}>
          {todas ? tr(`Mostrar só as ${MOSTRAR} maiores`, `Show only the top ${MOSTRAR}`) : tr(`Ver as ${q.data.length} sugestões`, `See all ${q.data.length} suggestions`)}
        </button>
      )}
    </div>
  )
}
