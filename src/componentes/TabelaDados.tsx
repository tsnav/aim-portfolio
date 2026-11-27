/** Tabela de dados (TanStack Table) com busca, ordenação, linha clicável e exportação CSV. */
import { useId, useMemo, useState, type ReactNode } from 'react'
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react'
import { cx } from './base'
import { tr } from '@/lib/idioma'
import { Dica, textoDaDica, type FonteDica } from './Dica'

/** `dica`: texto da dica do cabeçalho; sem ela, a dica vem do glossário pelo texto do cabeçalho. */
export type Coluna<T> = ColumnDef<T, unknown> & { alinhar?: 'direita'; exportar?: (linha: T) => string | number; dica?: FonteDica }

type TabelaDadosProps<T> = {
  dados: T[]
  colunas: Coluna<T>[]
  rotulo: string
  aoClicarLinha?: (linha: T) => void
  linhaDestacada?: (linha: T) => boolean
  busca?: boolean
  placeholderBusca?: string
  porPagina?: number
  ordemInicial?: SortingState
  arquivo?: string
  compacta?: boolean
  rodape?: ReactNode
  vazio?: ReactNode
  /** Contexto do glossário para cabeçalhos que mudam de sentido conforme a tela (ex.: "extracao"). */
  contexto?: string
}

function csv<T>(linhas: T[], colunas: Coluna<T>[]): string {
  const validas = colunas.filter((c) => c.exportar)
  const cab = validas.map((c) => (typeof c.header === 'string' ? c.header : c.id ?? '')).join(';')
  const corpo = linhas.map((l) => validas.map((c) => String(c.exportar?.(l) ?? '').replace(/;/g, ',')).join(';'))
  return [cab, ...corpo].join('\n')
}

export function TabelaDados<T>({
  dados, colunas, rotulo, aoClicarLinha, linhaDestacada, busca = true, placeholderBusca = tr('Buscar na tabela', 'Search the table'),
  porPagina = 12, ordemInicial = [], arquivo, compacta, rodape, vazio, contexto,
}: TabelaDadosProps<T>) {
  const idDica = useId()
  const [filtro, setFiltro] = useState('')
  const [ordem, setOrdem] = useState<SortingState>(ordemInicial)
  const tabela = useReactTable({
    data: dados,
    columns: colunas,
    state: { globalFilter: filtro, sorting: ordem },
    onGlobalFilterChange: setFiltro,
    onSortingChange: setOrdem,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: porPagina } },
  })
  const exportavel = useMemo(() => colunas.some((c) => c.exportar), [colunas])

  function exportar() {
    const linhas = tabela.getFilteredRowModel().rows.map((r) => r.original)
    const blob = new Blob(['﻿' + csv(linhas, colunas)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${arquivo ?? 'aim'}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const total = tabela.getFilteredRowModel().rows.length
  const pagina = tabela.getState().pagination
  const inicio = total === 0 ? 0 : pagina.pageIndex * pagina.pageSize + 1
  const fim = Math.min(total, (pagina.pageIndex + 1) * pagina.pageSize)

  return (
    <div className="min-w-0">
      {(busca || exportavel) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {busca && (
            <label className="flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-md bg-superficie px-3 text-tinta-3 shadow-[inset_0_0_0_1px_var(--c-borda-campo)] focus-within:shadow-[inset_0_0_0_2px_var(--c-acento)] sm:max-w-sm">
              <Search aria-hidden className="h-4 w-4" />
              <span className="sr-only">{placeholderBusca}</span>
              <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder={placeholderBusca}
                className="h-full w-full bg-transparent text-[14px] text-tinta outline-none focus-visible:outline-none placeholder:text-tinta-3" />
            </label>
          )}
          {exportavel && (
            <button type="button" onClick={exportar} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-sm px-3 text-[13px] font-semibold text-tinta-2 hover:bg-superficie-2 hover:text-tinta">
              <Download aria-hidden className="h-4 w-4" />{tr('Exportar CSV', 'Export CSV')}
            </button>
          )}
        </div>
      )}
      {/* região rolável focável: quem usa teclado consegue rolar a tabela larga na horizontal */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tr(`${rotulo} (tabela rolável)`, `${rotulo} (scrollable table)`)}>
        {aoClicarLinha && <span id={idDica} className="sr-only">{tr('Enter abre o detalhe', 'Press Enter to open details')}</span>}
        <table aria-label={rotulo} className="w-full border-collapse text-[14px]">
          <thead>
            {tabela.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => {
                  const col = h.column.columnDef as Coluna<T>
                  const dir = h.column.getIsSorted()
                  const dica = textoDaDica(col.dica, typeof col.header === 'string' ? col.header : undefined, contexto)
                  return (
                    <th key={h.id} scope="col" aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                      className={cx('whitespace-nowrap border-b border-linha px-4 pb-3 text-[13px] font-medium text-tinta-3 first:pl-0 last:pr-0',
                        col.alinhar === 'direita' ? 'text-right' : 'text-left')}>
                      {h.column.getCanSort() ? (
                        <Dica texto={dica}>
                          <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-tinta">
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {dir === 'asc' && <ArrowUp aria-hidden className="h-3 w-3" />}
                            {dir === 'desc' && <ArrowDown aria-hidden className="h-3 w-3" />}
                          </button>
                        </Dica>
                      ) : <Dica texto={dica}><span>{flexRender(h.column.columnDef.header, h.getContext())}</span></Dica>}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {tabela.getRowModel().rows.map((r) => {
              const destaque = linhaDestacada?.(r.original)
              return (
                <tr key={r.id}
                  onClick={aoClicarLinha ? () => aoClicarLinha(r.original) : undefined}
                  onKeyDown={aoClicarLinha ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); aoClicarLinha(r.original) } } : undefined}
                  tabIndex={aoClicarLinha ? 0 : undefined}
                  aria-describedby={aoClicarLinha ? idDica : undefined}
                  className={cx('group', aoClicarLinha && 'cursor-pointer', destaque ? 'bg-critico-bg/60 hover:bg-critico-bg' : 'hover:bg-[#FCFBF9]')}>
                  {r.getVisibleCells().map((c) => {
                    const col = c.column.columnDef as Coluna<T>
                    return (
                      <td key={c.id} className={cx('border-b border-linha px-4 align-middle first:pl-0 last:pr-0',
                        compacta ? 'py-2.5' : 'py-3.5', col.alinhar === 'direita' && 'num text-right',
                        destaque && 'first:shadow-[inset_3px_0_0_var(--c-critico)] first:pl-3')}>
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {total === 0 && <div className="pt-4">{vazio ?? <p className="text-[13px] text-tinta-2">{tr('Nenhuma linha com estes filtros.', 'No rows match these filters.')}</p>}</div>}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px] text-tinta-3">
        <span role="status" className="num">{total > 0 ? tr(`Mostrando ${inicio} a ${fim} de ${total}`, `Showing ${inicio} to ${fim} of ${total}`) : ''}</span>
        {rodape}
        {tabela.getPageCount() > 1 && (
          <span className="ml-auto flex items-center gap-1">
            <button type="button" disabled={!tabela.getCanPreviousPage()} onClick={() => tabela.previousPage()}
              className="h-8 rounded-sm px-3 font-semibold text-tinta-2 hover:bg-superficie-2 disabled:opacity-40">{tr('Anterior', 'Previous')}</button>
            <span className="num px-1">{tr(`Página ${pagina.pageIndex + 1} de ${tabela.getPageCount()}`, `Page ${pagina.pageIndex + 1} of ${tabela.getPageCount()}`)}</span>
            <button type="button" disabled={!tabela.getCanNextPage()} onClick={() => tabela.nextPage()}
              className="h-8 rounded-sm px-3 font-semibold text-tinta-2 hover:bg-superficie-2 disabled:opacity-40">{tr('Próxima', 'Next')}</button>
          </span>
        )}
      </div>
    </div>
  )
}
