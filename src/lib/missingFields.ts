// Vai trò file: Tô đỏ các ô bắt buộc còn trống trong popup và đưa con trỏ tới ô đầu tiên. Gõ vào ô nào thì ô đó hết đỏ.

type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const missingMessage = 'Điền các ô được tô đỏ.';

// Không truyền root thì xét popup đang mở trên cùng. Trả về true nếu còn ô trống.
export function missingFields(root: Element | null | undefined = [...document.querySelectorAll('[role="dialog"]:not([aria-hidden="true"], [inert])')].at(-1)): boolean {
  const blank = [...(root?.querySelectorAll<Input>('[aria-required="true"], [required]') ?? [])]
    .filter(field => !field.matches(':disabled') && !field.closest('[hidden]') && field.value?.trim() === '');
  blank.forEach(field => {
    field.setAttribute('aria-invalid', 'true');
    if (field.dataset.missing) return;
    field.dataset.missing = 'true';
    const clear = () => {
      if (!field.value.trim()) return;
      delete field.dataset.missing;
      field.removeAttribute('aria-invalid');
      field.removeEventListener('input', clear);
      field.removeEventListener('change', clear);
    };
    field.addEventListener('input', clear);
    field.addEventListener('change', clear);
  });
  blank[0]?.focus();
  return blank.length > 0;
}
