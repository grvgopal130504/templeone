import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { usePreferences } from '@/context/PreferencesContext';
import { Button, Card } from './ui';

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
    <Card className="overflow-x-auto">
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{t('common.noRecords')}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((h) => <th key={h.id} className="py-2 pr-4 font-medium">{flexRender(h.column.columnDef.header, h.getContext())}</th>)}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.original.id ?? row.id} className="border-t border-line align-top">
                {row.getVisibleCells().map((cell) => <td key={cell.id} className="py-2 pr-4">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {meta && pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm">
          <Button variant="outline" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>{t('common.previous')}</Button>
          <span>{t('common.page')} {meta.page} / {pages}</span>
          <Button variant="outline" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}>{t('common.next')}</Button>
        </div>
      )}
    </Card>
  );
}
