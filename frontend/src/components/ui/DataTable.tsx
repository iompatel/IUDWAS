import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { AppleCard } from './AppleCard';
import { AppleButton } from './AppleButton';
import { LoadingSpinner, EmptyState } from './LoadingSpinner';

export interface Column<T> {
  header: string;
  accessorKey?: keyof T | string;
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  onSort?: (columnKey: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  toolbar?: React.ReactNode;
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  loading = false,
  page = 1,
  limit = 10,
  total = 0,
  totalPages = 1,
  onPageChange,
  sortBy,
  sortOrder = 'DESC',
  onSort,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items matching your filter criteria.',
  emptyAction,
  toolbar,
}: DataTableProps<T>) {
  return (
    <AppleCard className="overflow-hidden rounded-[22px] p-0">
      {toolbar && (
        <div className="border-b border-[color:var(--separator)] p-4">
          {toolbar}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[color:var(--separator)]">
              {columns.map((col, idx) => {
                const sortable = !!col.sortable && !!col.accessorKey && !!onSort;
                const isActive = sortable && sortBy === col.accessorKey;
                const ariaSort: 'ascending' | 'descending' | 'none' = isActive
                  ? sortOrder === 'ASC'
                    ? 'ascending'
                    : 'descending'
                  : 'none';
                return (
                  <th
                    key={idx}
                    aria-sort={sortable ? ariaSort : undefined}
                    className={`px-4 py-3 text-[11px] font-semibold text-[color:var(--label-tertiary)] ${
                      sortable ? 'cursor-pointer select-none transition-colors hover:text-[color:var(--label-primary)]' : ''
                    } ${col.className || ''}`}
                    onClick={() => {
                      if (sortable) onSort(String(col.accessorKey));
                    }}
                    onKeyDown={(e) => {
                      if (sortable && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSort(String(col.accessorKey));
                      }
                    }}
                    tabIndex={sortable ? 0 : undefined}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{col.header}</span>
                      {sortable && (
                        <span className="text-[color:var(--label-quaternary)]" aria-hidden="true">
                          {isActive ? (
                            sortOrder === 'ASC' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-apple-blue" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-apple-blue" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-60" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--separator)]">
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="py-16 text-center">
                  <LoadingSpinner message="Loading records..." />
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12">
                  <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr
                  key={row.id || row.user_id || row.document_id || row.department_id || rowIdx}
                  className="group transition-colors hover:bg-[color:var(--fill)]"
                >
                  {columns.map((col, colIdx) => (
                    <td key={colIdx} className={`px-4 py-3.5 align-middle text-[13px] text-[color:var(--label-primary)] ${col.className || ''}`}>
                      {col.cell ? col.cell(row) : col.accessorKey ? row[col.accessorKey as string] : null}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 0 && onPageChange && (
        <div className="flex flex-col items-center justify-between gap-4 border-t border-[color:var(--separator)] px-4 py-3 text-[11px] text-[color:var(--label-tertiary)] sm:flex-row">
          <div className="num">
            Showing <span className="font-semibold text-[color:var(--label-primary)]">{data.length > 0 ? (page - 1) * limit + 1 : 0}</span> to{' '}
            <span className="font-semibold text-[color:var(--label-primary)]">{Math.min(page * limit, total)}</span> of{' '}
            <span className="font-semibold text-[color:var(--label-primary)]">{total}</span>
          </div>

          <div className="flex items-center gap-1">
            <AppleButton
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(1)}
              disabled={page <= 1}
              aria-label="Go to first page"
              icon={<ChevronsLeft className="h-4 w-4" />}
            />
            <AppleButton
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Go to previous page"
              icon={<ChevronLeft className="h-4 w-4" />}
            />
            <span className="num px-2 text-[11px] font-semibold text-[color:var(--label-secondary)]">
              {page} / {totalPages}
            </span>
            <AppleButton
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              aria-label="Go to next page"
              icon={<ChevronRight className="h-4 w-4" />}
            />
            <AppleButton
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(totalPages)}
              disabled={page >= totalPages}
              aria-label="Go to last page"
              icon={<ChevronsRight className="h-4 w-4" />}
            />
          </div>
        </div>
      )}
    </AppleCard>
  );
}
