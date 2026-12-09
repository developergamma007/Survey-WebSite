"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Filter, Loader2, Search } from "lucide-react";
import { displayColumnFilterValue } from "@/lib/columnFilters";
import { captureScrollPositions, focusWithoutScroll, type ScrollCapture } from "@/lib/scrollPreserve";

const PAGE_SIZE = 30;
const PANEL_WIDTH = 288;
const PANEL_MAX_HEIGHT = 340;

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
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const openScrollRef = useRef<ScrollCapture | null>(null);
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

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
    let left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openUp = spaceBelow < 200 && rect.top > spaceBelow;
    setMenuStyle({
      position: "fixed",
      left,
      width,
      zIndex: 10050,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 6, maxHeight: PANEL_MAX_HEIGHT }
        : { top: rect.bottom + 6, maxHeight: Math.min(PANEL_MAX_HEIGHT, spaceBelow) }),
    });
  }, []);

  useEffect(() => {
    if (!open) {
      openScrollRef.current = null;
      return;
    }
    updateMenuPosition();
    requestAnimationFrame(() => {
      focusWithoutScroll(searchInputRef.current, openScrollRef.current);
    });
    const onReflow = () => updateMenuPosition();
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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

  const panel = open ? (
    <div
      ref={menuRef}
      id={panelId}
      role="dialog"
      aria-label={`Filter ${label}`}
      className="ps-column-filter-menu rounded-xl border border-slate-200 bg-white p-2 shadow-2xl"
      style={menuStyle}
    >
      <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
        <input
          ref={searchInputRef}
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
  ) : null;

  return (
    <div className="relative flex w-full min-w-0 items-center gap-1">
      <span className="ps-th-label min-w-0 flex-1 truncate normal-case tracking-normal" title={label}>
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Filter ${label}`}
        aria-pressed={active}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => {
            const next = !v;
            if (next) {
              openScrollRef.current = captureScrollPositions(triggerRef.current);
            }
            return next;
          });
        }}
        className={`inline-flex shrink-0 rounded-md p-0.5 transition disabled:opacity-40 ${
          active
            ? "bg-indigo-100 text-indigo-700"
            : tone === "light"
              ? "text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              : "text-white/80 hover:bg-white/15 hover:text-white"
        }`}
      >
        <Filter
          size={12}
          strokeWidth={active ? 2 : 2.5}
          className={active ? "fill-indigo-600 stroke-indigo-700" : "fill-none"}
        />
        {active ? (
          <span className="ml-0.5 text-[9px] font-bold tabular-nums">{selected.length}</span>
        ) : null}
      </button>
      {typeof document !== "undefined" && panel ? createPortal(panel, document.body) : null}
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