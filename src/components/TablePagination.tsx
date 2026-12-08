"use client";

type Props = {
  total: number;
  offset: number;
  pageSize: number;
  onPageChange: (nextOffset: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
};

export default function TablePagination({
  total,
  offset,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [25, 50, 100],
}: Props) {
  const safeSize = pageSize > 0 ? pageSize : 50;
  const currentPage = Math.floor(offset / safeSize) + 1;
  const pageCount = total === 0 ? 1 : Math.ceil(total / safeSize);
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + safeSize, total);

  const go = (page: number) => {
    const clamped = Math.max(1, Math.min(page, pageCount));
    onPageChange((clamped - 1) * safeSize);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-2 py-2 text-[11px] font-semibold text-slate-600">
      <span>
        {total === 0 ? "No rows" : `Showing ${from}–${to} of ${total}`}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {onPageSizeChange ? (
          <label className="flex items-center gap-1">
            Rows
            <select
              className="rounded border border-slate-200 px-1 py-0.5 text-[11px]"
              value={safeSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="button"
          className="rounded border border-slate-200 px-2 py-0.5 disabled:opacity-40"
          disabled={currentPage <= 1}
          onClick={() => go(currentPage - 1)}
        >
          Previous
        </button>
        <span>
          Page {currentPage} / {pageCount}
        </span>
        <button
          type="button"
          className="rounded border border-slate-200 px-2 py-0.5 disabled:opacity-40"
          disabled={currentPage >= pageCount}
          onClick={() => go(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}