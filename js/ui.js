// Shared UI helpers: escaping, bottom sheet dialog, toast.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const signed = (n) => (n >= 0 ? '+' : '') + n;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/* ---------- Bottom sheet ---------- */
const dlg = document.getElementById('sheet');
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

/**
 * Open the bottom sheet.
 * actions: [{ label, kind: 'primary'|'danger', onClick(dlg) }]; return false from onClick to keep it open.
 * The primary action also runs when Enter is pressed in a field.
 */
export function openSheet({ title, html, actions = [], onMount, onClose }) {
  if (dlg.open) dlg.close();
  dlg.innerHTML = `
    <form class="sheet-inner" novalidate>
      <header class="sheet-head">
        <h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close">✕</button>
      </header>
      <div class="sheet-body">${html}</div>
      ${actions.length ? `<footer class="sheet-actions">${actions.map((a, i) =>
        `<button type="${a.kind === 'primary' ? 'submit' : 'button'}" data-i="${i}" class="btn ${a.kind || ''}">${esc(a.label)}</button>`).join('')}</footer>` : ''}
    </form>`;
  const form = dlg.querySelector('form');
  const run = (i) => {
    const a = actions[i];
    const keep = a.onClick ? a.onClick(dlg) === false : false;
    if (!keep) dlg.close();
  };
  dlg.querySelector('[data-close]').onclick = () => dlg.close();
  dlg.querySelectorAll('.sheet-actions [data-i]').forEach((b) => {
    if (b.type === 'button') b.onclick = () => run(+b.dataset.i);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p = actions.findIndex((a) => a.kind === 'primary');
    if (p >= 0) run(p);
  });
  if (onClose) dlg.addEventListener('close', onClose, { once: true });
  dlg.showModal();
  onMount?.(dlg);
  return dlg;
}

export const closeSheet = () => dlg.open && dlg.close();
export const sheetEl = dlg;

/** Ask for a number. Resolves to the number, or null if cancelled. */
export function promptNumber(title, { label = 'Amount', value = '', okLabel = 'OK' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title,
      html: `<label class="field"><span>${esc(label)}</span><input type="number" inputmode="numeric" name="n" value="${esc(value)}"></label>`,
      actions: [
        { label: 'Cancel' },
        { label: okLabel, kind: 'primary', onClick: (d) => {
          const v = parseInt(d.querySelector('[name=n]').value, 10);
          if (Number.isNaN(v)) return false;
          done = true; resolve(v);
        } },
      ],
      onMount: (d) => { const i = d.querySelector('input'); i.focus(); i.select(); },
      onClose: () => { if (!done) resolve(null); },
    });
  });
}

/** Yes/no confirmation. */
export function confirmSheet(title, message, { okLabel = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title,
      html: `<p>${esc(message)}</p>`,
      actions: [
        { label: 'Cancel' },
        { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => { done = true; resolve(true); } },
      ],
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

/* ---------- Toast (uses the popover top layer so it shows above open sheets) ---------- */
const toastEl = document.getElementById('toast');
let hideTimer = null;
const hasPopover = typeof toastEl.showPopover === 'function';

function hideToast() {
  if (hasPopover) { try { toastEl.hidePopover(); } catch { /* not open */ } }
  toastEl.classList.remove('show');
}
toastEl.addEventListener('click', hideToast);

export function showToast(html, cls = '', ms = 3200) {
  toastEl.className = cls;
  toastEl.innerHTML = html;
  hideToast();
  if (hasPopover) toastEl.showPopover(); else toastEl.classList.add('show');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hideToast, ms);
}

export const toast = (msg, ms = 2400) => showToast(esc(msg), 'msg', ms);

/** Download text as a file (used for character export). */
export function downloadFile(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
