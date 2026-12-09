const modal = document.getElementById('modal') as HTMLDivElement;
const body = document.getElementById('modalBody') as HTMLDivElement;
const toastEl = document.getElementById('toast') as HTMLDivElement;
let dismissable = true;
let onClose: (() => void) | null = null;

export function openModal(html: string, opts: { cls?: string; dismissable?: boolean; onClose?: () => void } = {}) {
  body.className = `sheet ${opts.cls ?? ''}`;
  body.innerHTML = html;
  dismissable = opts.dismissable ?? true;
  onClose = opts.onClose ?? null;
  modal.hidden = false;
  body.scrollTop = 0;
  const first = body.querySelector<HTMLElement>('[autofocus], .opts button, button.primary, input');
  first?.focus({ preventScroll: true });
  return body;
}
export function closeModal() {
  modal.hidden = true;
  body.innerHTML = '';
  const cb = onClose; onClose = null;
  cb?.();
}
export const modalOpen = () => !modal.hidden;
export const modalBody = () => body;

modal.addEventListener('click', (e) => {
  if (e.target === modal && dismissable) closeModal();
  if ((e.target as HTMLElement).closest('[data-close]')) closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden && dismissable) closeModal();
});

let timer = 0;
export function toast(msg: string) {
  if (!msg) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(timer);
  timer = window.setTimeout(() => toastEl.classList.remove('show'), 3200);
}
