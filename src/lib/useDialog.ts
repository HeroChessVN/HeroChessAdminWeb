// Vai trò file: Bàn phím cho popup và khung trượt: đưa focus vào khi mở, giữ Tab bên trong, Esc đóng lớp trên cùng, trả focus khi đóng.

import { useEffect, useEffectEvent } from 'react';
import type { RefObject } from 'react';

const focusable = ':is(a[href], button, input, select, textarea, summary):not(:disabled, [tabindex="-1"])';
const visible = (element: HTMLElement) => element.getClientRects().length > 0;

// Các popup đang mở; chỉ popup mở sau cùng nhận phím.
const layers: HTMLElement[] = [];

export function useDialog(ref: RefObject<HTMLElement | null>, open: boolean, onEscape: () => void, initialFocus: string) {
  const escape = useEffectEvent(onEscape);
  const firstTarget = useEffectEvent((node: HTMLElement) =>
    [...node.querySelectorAll<HTMLElement>(initialFocus)].find(element => element.matches(focusable) && visible(element)));

  useEffect(() => {
    const node = ref.current;
    if (!open || !node) return;
    const opener = document.activeElement;
    layers.push(node);
    (firstTarget(node) ?? node).focus();

    const onKey = (event: KeyboardEvent) => {
      if (layers.at(-1) !== node) return;
      // Esc khi dropdown đang mở (focus ở option) chỉ đóng dropdown.
      if (event.key === 'Escape' && !(event.target instanceof HTMLOptionElement)) {
        // Chặn popup bên dưới nhận cùng phím Esc sau khi lớp này đóng.
        event.stopImmediatePropagation();
        escape();
      }
      if (event.key !== 'Tab') return;
      const items = [...node.querySelectorAll<HTMLElement>(focusable)].filter(visible);
      const edge = event.shiftKey ? items[0] : items.at(-1);
      const active = document.activeElement;
      if (active !== edge && active !== node && node.contains(active)) return;
      if (active === node && !event.shiftKey && items.length) return;
      event.preventDefault();
      ((event.shiftKey ? items.at(-1) : items[0]) ?? node).focus();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      layers.splice(layers.indexOf(node), 1);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, ref]);
}
