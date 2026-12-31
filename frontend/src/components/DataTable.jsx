import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { usePreferences } from '@/context/PreferencesContext';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Card, EmptyState } from './ui';

/** `columns` are [header translation key, cell renderer] pairs. */
export default function DataTable({ columns, rows, meta, onPage }) {
  const { t } = usePreferences();
  const table = useReactTable({
    data: rows,
    columns: columns.map(([key, render]) => ({ id: key, header: () => t(key), cell: ({ row }) => render(row.original) })),
    getCoreRowModel: getCoreRowModel(),
  });
  const pages = meta ? Math.max(Math.ceil(meta.total / meta.pageSize), 1) : 1;

  return (
    <Card className="overflow-hidden p-0">
      <div className="overflow-x-auto">
      {rows.length === 0 ? (
        <EmptyState title={t('common.noRecords')} />
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((h) => <th key={h.id} className="font-semibold">{flexRender(h.column.columnDef.header, h.getContext())}</th>)}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.original.id ?? row.id} className="border-t border-line align-top">
                {row.getVisibleCells().map((cell) => <td key={cell.id} >{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </div>
      {meta && pages > 1 && (
        <div className="flex items-center justify-end gap-3 border-t border-line bg-bg/60 px-4 py-2 text-xs">
          <Button variant="outline" className="h-8 rounded-full px-3 text-xs" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft size={14} />{t('common.previous')}</Button>
          <span className="font-semibold tabular-nums">{t('common.page')} {meta.page} / {pages}</span>
          <Button variant="outline" className="h-8 rounded-full px-3 text-xs" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}>{t('common.next')}<ChevronRight size={14} /></Button>
        </div>
      )}
    </Card>
  );
}
