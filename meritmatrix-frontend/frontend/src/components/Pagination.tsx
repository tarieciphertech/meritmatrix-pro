import type { Dispatch, SetStateAction } from 'react';

type PaginationProps = {
  page: number;
  pageSize: number;
  itemCount: number;
  hasNext: boolean;
  onPageChange: Dispatch<SetStateAction<number>>;
};

export default function Pagination({ page, pageSize, itemCount, hasNext, onPageChange }: PaginationProps) {
  if (itemCount === 0 && page === 0) return null;

  const firstItem = page * pageSize + 1;
  const lastItem = page * pageSize + itemCount;

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-slate-500" aria-live="polite">
        Showing {itemCount > 0 ? `${firstItem}–${lastItem}` : 'no records'} · Page {page + 1}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(current => Math.max(0, current - 1))}
          disabled={page === 0}
          className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPageChange(current => current + 1)}
          disabled={!hasNext}
          className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
