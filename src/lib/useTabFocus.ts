// Vai trò file: Giữ focus bàn phím khi đổi tab. Thanh tab nằm trong Card của từng nội dung nên bị dựng lại mỗi lần đổi.

import { useEffect, useRef } from 'react';

export function useTabFocus(active: string) {
  const nav = useRef<HTMLElement>(null);
  const previous = useRef(active);
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    nav.current?.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]')?.focus();
  }, [active]);
  return nav;
}
