'use client';

import { useRef, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, Bars3Icon, ChevronDoubleUpIcon } from '@heroicons/react/24/outline';

/**
 * A list you put in order: drag a row by its handle (mouse or finger), or use
 * the arrow buttons. `onReorder` gets the new order once a drag ends.
 */
export default function QueueList<T>({
  items,
  getKey,
  getLabel,
  renderRow,
  onReorder,
}: {
  items: T[];
  getKey: (item: T) => string | number;
  getLabel: (item: T) => string;
  renderRow: (item: T, index: number) => React.ReactNode;
  onReorder: (next: T[]) => void;
}) {
  const [draft, setDraft] = useState<T[] | null>(null);
  const [dragKey, setDragKey] = useState<string | number | null>(null);
  const [offset, setOffset] = useState(0);
  const rows = useRef(new Map<string | number, HTMLLIElement>());
  const drag = useRef<{ startY: number; base: number; order: T[] } | null>(null);
  const list = draft ?? items;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onReorder(next);
  };

  const onPointerDown = (event: React.PointerEvent, item: T) => {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, base: 0, order: [...items] };
    setDraft([...items]);
    setDragKey(getKey(item));
    setOffset(0);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const state = drag.current;
    if (!state || dragKey === null) return;
    let dy = event.clientY - state.startY - state.base;
    const order = state.order;
    const index = order.findIndex((item) => getKey(item) === dragKey);
    // Swap with a neighbour once the row passes the middle of it.
    const next = order[index + 1] && rows.current.get(getKey(order[index + 1]));
    const prev = order[index - 1] && rows.current.get(getKey(order[index - 1]));
    if (next && dy > next.offsetHeight / 2) {
      [order[index], order[index + 1]] = [order[index + 1], order[index]];
      state.base += next.offsetHeight;
      dy -= next.offsetHeight;
      setDraft([...order]);
    } else if (prev && dy < -prev.offsetHeight / 2) {
      [order[index], order[index - 1]] = [order[index - 1], order[index]];
      state.base -= prev.offsetHeight;
      dy += prev.offsetHeight;
      setDraft([...order]);
    }
    setOffset(dy);
  };

  const onPointerUp = () => {
    const state = drag.current;
    drag.current = null;
    setDragKey(null);
    setOffset(0);
    setDraft(null);
    if (!state) return;
    const changed = state.order.some((item, i) => getKey(item) !== getKey(items[i]));
    if (changed) onReorder(state.order);
  };

  return (
    <ol className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
      {list.map((item, index) => {
        const key = getKey(item);
        const dragging = key === dragKey;
        const label = getLabel(item);
        return (
          <li
            key={key}
            ref={(el) => {
              if (el) rows.current.set(key, el);
              else rows.current.delete(key);
            }}
            className={`relative flex items-center gap-2 bg-white px-2 py-2 sm:gap-3 sm:px-3 ${dragging ? 'z-10 rounded-lg shadow-lg ring-2 ring-amber-400' : ''}`}
            style={dragging ? { transform: `translateY(${offset}px)` } : undefined}
          >
            <button
              type="button"
              aria-label={`Drag to reorder ${label}`}
              title="Drag to reorder"
              onPointerDown={(e) => onPointerDown(e, item)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700 active:cursor-grabbing"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-gray-500">{index + 1}</span>
            <div className="min-w-0 flex-1">{renderRow(item, index)}</div>
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                onClick={() => move(index, 0)}
                disabled={index === 0 || dragKey !== null}
                aria-label={`Move ${label} to the top`}
                title="Move to top"
                className="hidden h-9 w-9 items-center justify-center rounded text-gray-500 hover:bg-gray-100 disabled:opacity-30 sm:flex"
              >
                <ChevronDoubleUpIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => move(index, index - 1)}
                disabled={index === 0 || dragKey !== null}
                aria-label={`Move ${label} up`}
                title="Move up"
                className="flex h-9 w-9 items-center justify-center rounded text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              >
                <ArrowUpIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => move(index, index + 1)}
                disabled={index === list.length - 1 || dragKey !== null}
                aria-label={`Move ${label} down`}
                title="Move down"
                className="flex h-9 w-9 items-center justify-center rounded text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              >
                <ArrowDownIcon className="h-4 w-4" />
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
