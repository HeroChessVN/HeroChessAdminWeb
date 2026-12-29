// Vai trò file: Tô đỏ các ô bắt buộc còn trống trong popup và đưa con trỏ tới ô đầu tiên. Gõ vào ô nào thì ô đó hết đỏ.

type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const missingMessage = 'Điền các ô được tô đỏ.';

// Không truyền root thì xét popup đang mở trên cùng. Trả về true nếu còn ô trống.
export function missingFields(root: Element | null | undefined = [...document.querySelectorAll('[role="dialog"]')].at(-1)): boolean {
  const blank = [...(root?.querySelectorAll<Input>('[aria-required="true"], [required]') ?? [])]
    .filter(field => !field.matches(':disabled') && field.value.trim() === '');
  blank.forEach(field => {
    field.setAttribute('aria-invalid', 'true');
    field.addEventListener('input', () => field.setAttribute('aria-invalid', 'false'), { once: true });
  });
  blank[0]?.focus();
  return blank.length > 0;
}
