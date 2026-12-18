// DM side of unknown power: a popup for each player roll while the switch is on,
// and a number pad to pick what the dice turn into.
import { on } from './store.js';
import { esc, openSheet, toast, closeSheet } from './ui.js';
import * as Session from './session.js';
import { facesForTotal, totalRange } from './dice.js';

const EXTRA_MS = 400; // the player waits a moment longer than the animation for a late tap
const cards = new Map(); // rid -> element
let stack = null;
let pad = null; // the number pad that's open: { id, rid, sent }

function getStack() {
  if (stack) return stack;
  stack = document.createElement('div');
  stack.id = 'intervene-stack';
  if (typeof stack.showPopover === 'function') stack.popover = 'manual';
  document.body.append(stack);
  return stack;
}

function showStack() {
  const el = getStack();
  if (el.popover) {
    try { el.hidePopover(); } catch { /* closed */ }
    el.showPopover(); // keep it above sheets
  }
}

function removeCard(rid) {
  cards.get(rid)?.remove();
  cards.delete(rid);
  if (!cards.size && stack?.popover) { try { stack.hidePopover(); } catch { /* closed */ } }
}

on('rolling', ({ id, name, rid, r, ms }) => {
  const el = document.createElement('div');
  el.className = 'iv-card';
  const life = (ms || 2000) + EXTRA_MS;
  el.innerHTML = `
    <div class="grow">
      <b>✦ ${esc(name)}</b> is rolling ${esc(r.label || r.expr)}
      <small>${esc(r.expr)} · real result <b>${r.total}</b></small>
    </div>
    <button type="button" class="btn">Intervene</button>
    <div class="iv-timer" style="animation-duration:${life}ms"></div>`;
  el.querySelector('button').onclick = () => {
    removeCard(rid);
    Session.intervene(id, rid);
    openPad(id, rid, name, r);
  };
  cards.set(rid, el);
  getStack().append(el);
  showStack();
  navigator.vibrate?.(40);
  setTimeout(() => removeCard(rid), life);
});

on('settled', ({ rid }) => removeCard(rid));

on('intervene-ok', ({ rid, ok }) => {
  if (ok || pad?.rid !== rid) return;
  pad.sent = true;
  closeSheet();
  toast('Too late, the dice already landed');
});

/* ---------- Number pad ---------- */

function openPad(id, rid, name, r) {
  const { min, max } = totalRange(r);
  let total = '';
  pad = { id, rid, sent: false };

  const send = (f) => {
    if (pad?.rid !== rid || pad.sent) return;
    pad.sent = true;
    Session.sendSurge(id, rid, f);
  };

  const draw = (d) => {
    const n = Number(total);
    const bad = total !== '' && (n < min || n > max);
    d.querySelector('.numpad-display').innerHTML = `<div class="np-box cur ${bad ? 'bad' : ''}"><small>final result · ${min} to ${max}</small>${total || '–'}</div>`;
  };

  const typed = (k) => {
    if (k === 'del') total = total.slice(0, -1);
    else if (k === 'clear') total = '';
    else if (total.length < 4) total = (total + k).replace(/^0+(?=\d)/, '');
  };

  openSheet({
    title: `✦ Unknown power: ${name}`,
    html: `
      <p class="muted" style="margin:0 0 4px">${esc(r.label || r.expr)} (${esc(r.expr)})</p>
      <p style="margin:0 0 8px">They rolled <b class="np-real">${r.total}</b>. What should the final result be?</p>
      <div class="numpad-display"></div>
      <div class="np-quick">
        <button type="button" class="btn small" data-q="${min}">Lowest (${min})</button>
        <button type="button" class="btn small" data-q="${max}">Highest (${max})</button>
      </div>
      <div class="numpad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}
        <button type="button" class="fn" data-k="del" aria-label="Delete">⌫</button>
        <button type="button" data-k="0">0</button>
        <button type="button" class="fn" data-k="clear">Clear</button>
      </div>`,
    actions: [
      { label: 'Let it stand', onClick: () => send(null) },
      { label: '✦ Re-roll to this', kind: 'primary', onClick: () => {
        const f = total === '' ? null : facesForTotal(r, Number(total));
        if (!f) { toast(`The final result can be ${min} to ${max} for ${r.expr}`); return false; }
        send(f);
      } },
    ],
    onMount: (d) => {
      draw(d);
      d.querySelector('form').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.k) typed(b.dataset.k);
        else if (b.dataset.q) total = b.dataset.q;
        else return;
        draw(d);
      });
    },
    onClose: () => send(null), // closing without choosing lets the roll stand
  });
}
