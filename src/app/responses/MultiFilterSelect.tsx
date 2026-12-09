"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Minus, Search } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  MULTI_FILTER_ALL,
  multiFilterTriggerLabel,
  optionAppearsSelected,
  toggleMultiAll,
  toggleMultiOption,
  type MultiFilterValue,
} from "@/lib/multiScopeFilter";
import {
  captureScrollPositions,
  focusWithoutScroll,
  restoreScrollPositions,
  type ScrollCapture,
} from "@/lib/scrollPreserve";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type MultiFilterOption = {
  value: string;
  label: string;
};

type Props = {
  options: MultiFilterOption[];
  value: MultiFilterValue;
  onChange: (value: MultiFilterValue) => void;
  allLabel: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
};

const MENU_WIDTH = 360;
const MENU_MAX_HEIGHT = 320;

export default function MultiFilterSelect({
  options,
  value,
  onChange,
  allLabel,
  disabled = false,
  className,
  searchable = true,
  searchPlaceholder = "Search…",
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const openScrollRef = useRef<ScrollCapture | null>(null);

  const allValues = useMemo(() => options.map((o) => o.value), [options]);
  const allChecked = value.mode === "all";
  const partiallyChecked = value.mode === "partial" && value.selected.length > 0;

  const triggerLabel = multiFilterTriggerLabel(value, allLabel, options);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(MENU_WIDTH, window.innerWidth - 16);
    let left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const openUp = spaceBelow < 220 && rect.top > spaceBelow;
    setMenuStyle({
      position: "fixed",
      left,
      width,
      zIndex: 9999,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 6, maxHeight: MENU_MAX_HEIGHT }
        : { top: rect.bottom + 6, maxHeight: Math.min(MENU_MAX_HEIGHT, spaceBelow) }),
    });
  };

  useEffect(() => {
    if (!open) {
      openScrollRef.current = null;
      return;
    }
    updateMenuPosition();
    const snapshot = openScrollRef.current;
    requestAnimationFrame(() => {
      focusWithoutScroll(searchInputRef.current, snapshot);
      restoreScrollPositions(snapshot);
    });
    const onReflow = () => updateMenuPosition();
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const menu = open ? (
    <div ref={menuRef} className="ps-ward-filter-menu ps-ward-filter-menu--portal" style={menuStyle} role="listbox">
      {searchable ? (
        <div className="ps-ward-filter-search">
          <Search size={14} className="shrink-0 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="ps-ward-filter-search-input"
          />
        </div>
      ) : null}
      <div className="ps-ward-filter-list custom-scrollbar">
        <button
          type="button"
          className={cn("ps-ward-filter-option", allChecked && "is-selected")}
          onClick={() => onChange(toggleMultiAll(value, allValues))}
        >
          <span className="flex items-center gap-2">
            <span className="ps-multi-filter-checkbox" aria-hidden>
              {value.mode === "none" ? null : partiallyChecked ? <Minus size={12} /> : allChecked ? <Check size={12} /> : null}
            </span>
            <span>{allLabel}</span>
          </span>
          {allChecked ? <Check size={14} className="text-indigo-600" /> : null}
        </button>
        <button
          type="button"
          className={cn("ps-ward-filter-option", value.mode === "none" && "is-selected")}
          onClick={() => onChange({ mode: "none", selected: [] })}
        >
          <span className="flex items-center gap-2">
            <span className="ps-multi-filter-checkbox">{value.mode === "none" ? <Check size={12} /> : null}</span>
            <span>Unselect all</span>
          </span>
        </button>
        {filtered.map((option) => {
          const checked = optionAppearsSelected(value, option.value, allValues);
          return (
            <button
              key={option.value}
              type="button"
              className={cn("ps-ward-filter-option", checked && "is-selected")}
              onClick={() => onChange(toggleMultiOption(value, option.value, allValues))}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="ps-multi-filter-checkbox">{checked ? <Check size={12} /> : null}</span>
                <span className="truncate">{option.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className={cn("ps-ward-filter", className)}>
      <button
        ref={triggerRef}
        type="button"
        className="ps-ward-filter-trigger"
        aria-expanded={open}
        disabled={disabled}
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
      >
        <span className="truncate">{triggerLabel}</span>
        <ChevronDown size={14} className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {typeof document !== "undefined" && menu ? createPortal(menu, document.body) : null}
    </div>
  );
}