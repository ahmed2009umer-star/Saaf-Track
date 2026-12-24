import type {ReactNode} from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  className?: string;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T extends {id: string}> {
  columns: DataTableColumn<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  caption?: string;
}

export function DataTable<T extends {id: string}>({
  columns,
  rows,
  onRowClick,
  emptyState,
  caption,
}: DataTableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <div>{emptyState}</div>;
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-left">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-[#DDE6E5] bg-[#F8FAFA]">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-4 py-2.5 text-[12px] font-medium text-[#68777D] whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                } ${col.className ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EAF0F0]">
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={`bg-[#FFFFFF] transition-colors duration-100 ${
                onRowClick
                  ? 'cursor-pointer hover:bg-[#F4F7F6] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#39D5CB]'
                  : 'hover:bg-[#FAFDFC]'
              }`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3 text-[13px] text-[#17242B] align-middle ${
                    col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                  } ${col.className ?? ''}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
