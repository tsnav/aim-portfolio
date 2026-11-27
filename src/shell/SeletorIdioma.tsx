/** Seletor de idioma da barra superior: EN | PT. Trocar recarrega a página no idioma escolhido. */
import { cx } from '@/componentes/base'
import { IDIOMA, trocarIdioma, type Idioma } from '@/lib/idioma'

const OPCOES: { valor: Idioma; rotulo: string; nome: string }[] = [
  { valor: 'en', rotulo: 'EN', nome: 'English' },
  { valor: 'pt', rotulo: 'PT', nome: 'Português' },
]

export function SeletorIdioma({ claro }: { claro?: boolean }) {
  return (
    <div role="group" aria-label={IDIOMA === 'en' ? 'Language' : 'Idioma'} className="flex items-center gap-0.5 text-[12px] font-semibold">
      {OPCOES.map((o) => {
        const atual = o.valor === IDIOMA
        return (
          <button key={o.valor} type="button" lang={o.valor === 'pt' ? 'pt-BR' : 'en'} aria-pressed={atual} aria-label={o.nome}
            onClick={() => { if (!atual) trocarIdioma(o.valor) }}
            className={cx('min-h-[28px] rounded-sm px-1.5',
              atual ? (claro ? 'text-papel underline underline-offset-2' : 'text-tinta underline decoration-acento decoration-2 underline-offset-4')
                : (claro ? 'text-acento-medio hover:text-papel' : 'text-tinta-3 hover:text-tinta'))}>
            {o.rotulo}
          </button>
        )
      })}
    </div>
  )
}
