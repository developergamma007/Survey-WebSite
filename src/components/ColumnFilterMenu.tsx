"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Filter, Loader2, Search } from "lucide-react";
import { displayColumnFilterValue } from "@/lib/columnFilters";

const PAGE_SIZE = 30;

type FetchPage = (args: { search: string; offset: number }) => Promise<{
  items: string[];
  total: number;
}>;

type Props = {
  columnKey: string;
  label: string;
  selected: string[];
  onChange: (values: string[]) => void;
  fetchPage: FetchPage;
  disabled?: boolean;
  /** Header background: field records use light, volunteer analysis uses dark gradient. */
  tone?: "light" | "dark";
};

export default function ColumnFilterMenu({
  columnKey,
  label,
  selected,
  onChange,
  fetchPage,
  disabled,
  tone = "dark",
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (offset: number, append: boolean, term: string) => {
      if (offset === 0) setLoading(true);
      else setLoadingMore(true);
      try {
        const page = await fetchPage({ search: term, offset });
        setTotal(page.total);
        setItems((prev) => (append ? [...prev, ...page.items] : page.items));
      } catch {
        if (!append) {
          setItems([]);
          setTotal(0);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [fetchPage],
  );

  useEffect(() => {
    if (!open) return;
    void load(0, false, debouncedSearch);
  }, [open, debouncedSearch, load, columnKey]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el || loadingMore || loading || items.length >= total) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
      void load(items.length, true, debouncedSearch);
    }
  };

  const toggleValue = (value: string) => {
    const next = selected.includes(value)
      ? selected.filter((v) => v !== value)
      : [...selected, value];
    onChange(next);
  };

  const active = selected.length > 0;

  return (
    <div className="relative flex w-full min-w-0 items-center gap-1" ref={wrapRef}>
      <span className="ps-th-label min-w-0 flex-1 truncate normal-case tracking-normal" title={label}>
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Filter ${label}`}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex shrink-0 rounded-md p-0.5 transition disabled:opacity-40 ${
          active
            ? "bg-indigo-100 text-indigo-700"
            : tone === "light"
              ? "text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              : "text-white/80 hover:bg-white/15 hover:text-white"
        }`}
      >
        <Filter size={12} strokeWidth={2.5} />
        {active ? (
          <span className="ml-0.5 text-[9px] font-bold tabular-nums">{selected.length}</span>
        ) : null}
      </button>

      {open ? (
        <div
          id={panelId}
          className="absolute left-0 top-full z-[80] mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search values…"
              className="w-full bg-transparent text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>
          <div
            ref={listRef}
            onScroll={onScroll}
            className="max-h-52 overflow-y-auto rounded-lg border border-slate-100"
          >
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : items.length === 0 ? (
              <p className="py-6 text-center text-xs font-medium text-slate-400">No values</p>
            ) : (
              <ul className="divide-y divide-slate-50">
                {items.map((value) => {
                  const checked = selected.includes(value);
                  return (
                    <li key={value}>
                      <label className="flex cursor-pointer items-start gap-2 px-2 py-2 text-xs hover:bg-slate-50">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={checked}
                          onChange={() => toggleValue(value)}
                        />
                        <span className="font-medium text-slate-700 break-all">
                          {displayColumnFilterValue(value)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {loadingMore ? (
              <MotionFooter />
            ) : items.length < total ? (
              <p className="py-2 text-center text-[10px] text-slate-400">Scroll for more…</p>
            ) : null}
          </div>
          <p className="mt-1.5 px-1 text-[10px] text-slate-400">
            {total} value{total === 1 ? "" : "s"} in full dataset
          </p>
        </div>
      ) : null}
    </div>
  );
}

function MotionFooter() {
  return (
    <div className="flex justify-center py-2">
      <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
    </div>
  );
}