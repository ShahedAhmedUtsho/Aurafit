"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

const EDGE = 96; // px from the viewport edge where the page starts scrolling
const SCROLL_STEP = 12;

/**
 * Drag-to-reorder for a vertical list, with no library: the handle captures the
 * pointer, and the item swaps with a neighbour as soon as the pointer passes
 * that neighbour's middle. Works with mouse, touch and pen. Keyboard users get
 * the same moves from the arrow keys on the handle (and the up/down buttons).
 */
export function useDragReorder({
  ids,
  move,
  onDrop,
}: {
  /** The list's item ids, in their current order. */
  ids: string[];
  move: (from: number, to: number) => void;
  onDrop?: (id: string, index: number) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // The handlers read this, not the state: state is stale until the next render.
  const active = useRef<string | null>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const idsRef = useRef(ids);
  const pointerY = useRef(0);
  const startIndex = useRef(-1);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    idsRef.current = ids;
  }, [ids]);

  const register = useCallback(
    (id: string) => (node: HTMLElement | null) => {
      if (node) nodes.current.set(id, node);
      else nodes.current.delete(id);
    },
    [],
  );

  const middle = (id: string | undefined) => {
    const node = id ? nodes.current.get(id) : undefined;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };

  const step = useCallback(
    (id: string) => {
      const list = idsRef.current;
      const index = list.indexOf(id);
      if (index < 0) return;
      const y = pointerY.current;
      // Passed several rows in one move (a fast flick)? Jump straight there.
      let target = index;
      while (target > 0 && y < (middle(list[target - 1]) ?? -Infinity)) target -= 1;
      while (target < list.length - 1 && y > (middle(list[target + 1]) ?? Infinity)) target += 1;
      if (target === index) return;
      move(index, target);
      idsRef.current = moveItem(list, index, target);
    },
    [move],
  );

  // While dragging near the top or bottom edge, scroll the page.
  const startAutoScroll = useCallback(
    (id: string) => {
      function tick() {
        const y = pointerY.current;
        let delta = 0;
        if (y < EDGE) delta = -SCROLL_STEP;
        else if (y > window.innerHeight - EDGE) delta = SCROLL_STEP;
        if (delta) {
          window.scrollBy(0, delta);
          step(id);
        }
        frame.current = requestAnimationFrame(tick);
      }
      frame.current = requestAnimationFrame(tick);
    },
    [step],
  );

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const handleProps = (id: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerY.current = event.clientY;
      active.current = id;
      startIndex.current = idsRef.current.indexOf(id);
      setDraggingId(id);
      startAutoScroll(id);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (active.current !== id) return;
      pointerY.current = event.clientY;
      step(id);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (active.current !== id) return;
      pointerY.current = event.clientY;
      step(id);
      active.current = null;
      stop();
      setDraggingId(null);
      const index = idsRef.current.indexOf(id);
      if (index !== startIndex.current) onDrop?.(id, index);
    },
    onPointerCancel: () => {
      active.current = null;
      stop();
      setDraggingId(null);
    },
    // No scrolling or text selection while the finger is on the handle.
    style: { touchAction: "none" as const },
  });

  return { draggingId, register, handleProps };
}

function moveItem(list: string[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
