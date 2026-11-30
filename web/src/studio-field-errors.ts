type Control = HTMLInputElement | HTMLSelectElement;
const errors = new Map<Control, HTMLElement>();
let sequence = 0;

export function clearFieldError(input: Control) {
  const error = errors.get(input);
  if (!error) return;
  input.removeAttribute('aria-invalid');
  const remaining = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(id => id && id !== error.id);
  if (remaining.length) input.setAttribute('aria-describedby', remaining.join(' '));
  else input.removeAttribute('aria-describedby');
  error.remove(); errors.delete(input);
}
export function clearFieldErrors() {
  for (const input of errors.keys()) clearFieldError(input);
}
export function showFieldError(input: Control, message: string) {
  clearFieldError(input);
  const error = document.createElement('small');
  error.id = `field-error-${++sequence}`; error.className = 'field-error';
  error.setAttribute('role', 'alert'); error.textContent = message;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
  (input.closest('label') ?? input.parentElement)!.append(error);
  errors.set(input, error);
}
export function focusFieldError(reveal?: (input: Control) => void) {
  const input = [...errors.keys()].find(input => !input.matches(':disabled'));
  if (!input) return false;
  reveal?.(input);
  for (let parent = input.parentElement; parent; parent = parent.parentElement)
    if (parent instanceof HTMLDetailsElement) parent.open = true;
  input.focus(); input.scrollIntoView({block: 'center'});
  return true;
}
