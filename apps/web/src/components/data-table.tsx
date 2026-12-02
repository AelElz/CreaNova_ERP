'use client';
import { useState } from 'react';
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';

/** Apple-style table on top of TanStack Table (sorting + global filter). */
export function DataTable<T>({
  data, columns, filter, onRowClick, empty = tr('Nothing here yet'), mobileCard,
}: {
  data: T[];
  columns: ColumnDef<T, any>[];
  filter?: string;
  onRowClick?: (row: T) => void;
  empty?: string;
  /** On phones, render each row as a card instead of a wide table. */
  mobileCard?: (row: T) => React.ReactNode;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const rows = table.getRowModel().rows;
  return (
    <>
    {mobileCard && (
      <div className="space-y-2.5 md:hidden">
        {rows.map((r) => (
          <div key={r.id} onClick={() => onRowClick?.(r.original)} className={cn('rounded-2xl border border-line/60 bg-card p-4 shadow-card dark:shadow-none', onRowClick && 'cursor-pointer active:scale-[0.99]')}>
            {mobileCard(r.original)}
          </div>
        ))}
        {!rows.length && <p className="py-10 text-center text-sm text-muted">{empty}</p>}
      </div>
    )}
    <div className={cn('overflow-x-auto rounded-3xl border border-line/60 bg-card shadow-card dark:shadow-none', mobileCard && 'hidden md:block')}>
      <table className="w-full text-left text-sm">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line/70">
              {hg.headers.map((h) => (
                <th key={h.id} className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
                  {h.isPlaceholder ? null : h.column.getCanSort() ? (
                    <button onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-ink">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getIsSorted() === 'asc' ? <ArrowUp className="h-3 w-3" /> : h.column.getIsSorted() === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ChevronsUpDown className="h-3 w-3 opacity-40" />}
                    </button>
                  ) : flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id} onClick={() => onRowClick?.(r.original)} className={cn('border-b border-line/50 last:border-0 transition', onRowClick && 'cursor-pointer hover:bg-surface/70')}>
              {r.getVisibleCells().map((c) => <td key={c.id} className="whitespace-nowrap px-4 py-3">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
            </tr>
          ))}
          {!table.getRowModel().rows.length && (
            <tr><td colSpan={columns.length} className="px-4 py-12 text-center text-muted">{empty}</td></tr>
          )}
        </tbody>
      </table>
    </div>
    </>
  );
}
