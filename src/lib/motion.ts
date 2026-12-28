// Vai trò file: Chuyển động dùng chung. Kiểu dáng nằm ở mục "Chuyển động" trong styles.css.

export const motionAllowed = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dài hơn hiệu ứng đóng trong styles.css (180ms) vài khung hình, để không bị cắt ngang.
const CLOSE_MS = 240;

// closeMotion: Gắn vào ref của popup, menu, thông báo. React gỡ phần tử ngay khi đóng, nên ta để lại
// một bản sao không tương tác, chạy hiệu ứng đóng rồi tự xóa. Trạng thái và logic đóng không bị trễ.
export function closeMotion(node: HTMLElement | null) {
  if (!node) return;
  return () => {
    const parent = node.parentNode;
    if (!parent || !motionAllowed()) return;
    const next = node.nextSibling;
    const ghost = node.cloneNode(true) as HTMLElement;

    // cloneNode không chép giá trị đang nhập và vị trí cuộn.
    const originals = [node, ...node.querySelectorAll<HTMLElement>('*')];
    const copies = [ghost, ...ghost.querySelectorAll<HTMLElement>('*')];
    const scrolled: [HTMLElement, number][] = [];
    originals.forEach((from, index) => {
      const to = copies[index];
      if (!to) return;
      if (from.scrollTop) scrolled.push([to, from.scrollTop]);
      if (from instanceof HTMLInputElement && from.type !== 'file') {
        (to as HTMLInputElement).value = from.value;
        (to as HTMLInputElement).checked = from.checked;
      } else if (from instanceof HTMLTextAreaElement || from instanceof HTMLSelectElement) {
        (to as HTMLTextAreaElement | HTMLSelectElement).value = from.value;
      }
      // Tránh trùng id và trùng nhóm radio với phần tử thật nếu popup được mở lại ngay.
      to.removeAttribute('id');
      to.removeAttribute('name');
    });
    ghost.removeAttribute('role');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.dataset.closing = '';
    ghost.style.height = `${node.offsetHeight}px`;

    queueMicrotask(() => {
      // node còn trên trang: StrictMode chỉ gắn lại ref. parent đã mất: cả trang vừa bị thay.
      if (node.isConnected || !parent.isConnected) return;
      parent.insertBefore(ghost, next?.parentNode === parent ? next : null);
      scrolled.forEach(([element, top]) => { element.scrollTop = top; });
      window.setTimeout(() => ghost.remove(), CLOSE_MS);
    });
  };
}
