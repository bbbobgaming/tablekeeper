// Combat / initiative tracker tab.
import { save, uid, activeGame, emit } from './store.js';
import { esc, clamp, openSheet, promptNumber, toast, signed } from './ui.js';
import { rollQuiet } from './dice.js';
import { ALL_STATUS } from './srd.js';
import { openMonsterSearch } from './rules.js';
import { storyBarHTML } from './adventure.js';

let root = null;
const cs = () => activeGame().combat;

function sortList() {
  cs().list.sort((a, b) => b.init - a.init || (b.initMod || 0) - (a.initMod || 0));
}

/** Add one or more combatants. Initiative is rolled unless given. */
export function addCombatants({ name, count = 1, initMod: im = 0, init = null, hp = 0, ac = null, pc = false, clientId = null }) {
  const n = clamp(Number(count) || 1, 1, 30);
  const base = name.trim() || 'Combatant';
  const sameBase = cs().list.filter((x) => x.base === base).length;
  for (let i = 0; i < n; i++) {
    const label = n > 1 || sameBase ? `${base} ${sameBase + i + 1}` : base;
    const initVal = init ?? rollQuiet(`1d20${im ? signed(im) : ''}`).total;
    cs().list.push({ id: uid(), base, name: label, init: initVal, initMod: im, hp: hp || 0, maxHp: hp || 0, ac, pc, clientId, conds: [] });
  }
  sortList();
  save();
}

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
}

const hpCls = (p) => (p <= 25 ? 'low' : p <= 50 ? 'mid' : '');

function rowHTML(x) {
  const c = cs();
  const active = x.id === c.activeId;
  const pct = x.maxHp ? clamp((x.hp / x.maxHp) * 100, 0, 100) : 0;
  const down = x.maxHp > 0 && x.hp <= 0;
  return `
    <li class="combatant ${active ? 'active' : ''} ${down ? 'down' : ''} ${x.pc ? 'pc' : ''}" data-id="${x.id}">
      <button class="init-badge" data-act="init" aria-label="Initiative ${x.init}, tap to edit">${x.init}</button>
      <div class="c-main">
        <div class="c-name">${esc(x.name)}
          ${x.ac !== null && x.ac !== '' && x.ac !== undefined ? `<span class="tag">AC ${esc(x.ac)}</span>` : ''}
          ${x.pc ? `<span class="tag pc">${x.clientId ? 'Player' : 'PC'}</span>` : ''}
        </div>
        ${x.maxHp ? `<div class="hpbar"><i style="width:${pct}%" class="${hpCls(pct)}"></i></div>` : ''}
        <div class="chips conds">
          ${x.conds.map((n) => `<button class="chip cond" data-act="cond-info" data-cond="${esc(n)}">${esc(n)}</button>`).join('')}
          <button class="chip add" data-act="cond-add">＋ Condition</button>
        </div>
      </div>
      <div class="c-side">
        <button class="hp-btn" data-act="hp" aria-label="Hit points">${x.maxHp ? `${x.hp}<small>/${x.maxHp}</small>` : 'HP'}</button>
        <button class="icon-btn" data-act="more" aria-label="More options for ${esc(x.name)}">⋯</button>
      </div>
    </li>`;
}

export function render() {
  const c = cs();
  const current = c.list.find((x) => x.id === c.activeId);
  root.innerHTML = `
    ${storyBarHTML()}
    <div class="card turn-bar">
      <div class="round"><span class="muted">Round</span><b>${current ? c.round : '–'}</b></div>
      <div class="turn-name">${current ? `${esc(current.name)}’s turn` : c.list.length ? 'Ready when you are' : '<span class="muted">Add combatants to begin</span>'}</div>
      ${current ? '<button class="btn" data-act="prev" aria-label="Previous turn">‹</button>' : ''}
      <button class="btn primary" data-act="next" ${c.list.length ? '' : 'disabled'}>${current ? 'Next ›' : 'Start'}</button>
    </div>

    <div class="row wrap toolbar">
      <button class="btn small" data-act="add">＋ Combatant</button>
      <button class="btn small" data-act="monsters">＋ SRD monster</button>
      ${c.list.length ? '<button class="btn small danger" data-act="end">End combat</button>' : ''}
    </div>

    ${c.list.length
      ? `<ul class="clist">${c.list.map(rowHTML).join('')}</ul>`
      : `<div class="empty"><p>Add player characters and monsters. Initiative is rolled for you, and you can tap any initiative number to change it.</p></div>`}`;
}

function scrollToActive() {
  root.querySelector('.combatant.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function step(dir) {
  const c = cs();
  if (!c.list.length) return;
  let i = c.list.findIndex((x) => x.id === c.activeId);
  if (i === -1) {
    c.activeId = c.list[0].id;
    c.round = 1;
  } else if (dir > 0) {
    i += 1;
    if (i >= c.list.length) { i = 0; c.round += 1; }
    c.activeId = c.list[i].id;
  } else {
    i -= 1;
    if (i < 0) {
      if (c.round <= 1) return;
      i = c.list.length - 1;
      c.round -= 1;
    }
    c.activeId = c.list[i].id;
  }
  save();
  render();
  scrollToActive();
  emit('turn');
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  const act = t.dataset.act;
  const li = t.closest('.combatant');
  const x = li ? cs().list.find((y) => y.id === li.dataset.id) : null;

  switch (act) {
    case 'next': return step(1);
    case 'prev': return step(-1);
    case 'add': return addDialog();
    case 'monsters': return openMonsterSearch();
    case 'end': return endCombat();
    case 'init': return editInit(x);
    case 'hp': return hpDialog(x);
    case 'more': return moreDialog(x);
    case 'cond-add': return conditionPicker(x);
    case 'cond-info': return conditionInfo(x, t.dataset.cond);
    default:
  }
}

function addDialog() {
  openSheet({
    title: 'Add combatant',
    html: `
      <label class="field"><span>Name</span><input name="name" placeholder="Goblin" autocomplete="off"></label>
      <div class="grid2">
        <label class="field"><span>How many</span><input name="count" type="number" inputmode="numeric" value="1" min="1" max="30"></label>
        <label class="field"><span>Initiative modifier</span><input name="mod" type="number" inputmode="numeric" value="0"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Hit points</span><input name="hp" type="number" inputmode="numeric" placeholder="optional"></label>
        <label class="field"><span>Armor class</span><input name="ac" type="number" inputmode="numeric" placeholder="optional"></label>
      </div>
      <label class="field"><span>Initiative (leave blank to roll)</span><input name="init" type="number" inputmode="numeric" placeholder="roll for me"></label>
      <label class="row mt" style="gap:10px"><input type="checkbox" name="pc" style="width:22px;min-height:22px"> <span>Player character</span></label>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Add', kind: 'primary', onClick: (d) => {
        const v = (n) => d.querySelector(`[name=${n}]`).value.trim();
        if (!v('name')) { toast('Enter a name'); return false; }
        addCombatants({
          name: v('name'),
          count: Number(v('count')) || 1,
          initMod: Number(v('mod')) || 0,
          init: v('init') === '' ? null : Number(v('init')),
          hp: Number(v('hp')) || 0,
          ac: v('ac') === '' ? null : Number(v('ac')),
          pc: d.querySelector('[name=pc]').checked,
        });
        render();
      } },
    ],
    onMount: (d) => d.querySelector('[name=name]').focus(),
  });
}

async function editInit(x) {
  const v = await promptNumber(`${x.name}: initiative`, { label: 'Initiative', value: x.init });
  if (v == null) return;
  x.init = v;
  sortList();
  save();
  render();
}

function hpDialog(x) {
  const apply = (kind) => (d) => {
    const n = parseInt(d.querySelector('[name=n]').value, 10);
    if (Number.isNaN(n)) return false;
    if (kind === 'damage') x.hp = Math.max(0, x.hp - n);
    if (kind === 'heal') x.hp = x.maxHp ? Math.min(x.maxHp, x.hp + n) : x.hp + n;
    if (kind === 'set') { x.hp = Math.max(0, n); if (!x.maxHp || n > x.maxHp) x.maxHp = n; }
    save();
    render();
  };
  openSheet({
    title: `${x.name}: hit points`,
    html: `
      <p class="muted" style="margin-top:0">Current: <b style="color:var(--text)">${x.hp}${x.maxHp ? ` / ${x.maxHp}` : ''}</b></p>
      <label class="field"><span>Amount</span><input type="number" inputmode="numeric" name="n" min="0"></label>`,
    actions: [
      { label: 'Set', onClick: apply('set') },
      { label: 'Heal', onClick: apply('heal') },
      { label: 'Damage', kind: 'primary', onClick: apply('damage') },
    ],
    onMount: (d) => d.querySelector('input').focus(),
  });
}

function moreDialog(x) {
  openSheet({
    title: x.name,
    html: `
      <label class="field"><span>Name</span><input name="name" value="${esc(x.name)}"></label>
      <div class="grid2">
        <label class="field"><span>Armor class</span><input name="ac" type="number" inputmode="numeric" value="${esc(x.ac ?? '')}"></label>
        <label class="field"><span>Max HP</span><input name="maxHp" type="number" inputmode="numeric" value="${esc(x.maxHp || '')}"></label>
      </div>
      <div class="row mt">
        <button type="button" class="btn grow" data-m="dup">Duplicate</button>
        <button type="button" class="btn grow danger" data-m="remove">Remove</button>
      </div>`,
    actions: [
      { label: 'Cancel' },
      { label: 'Save', kind: 'primary', onClick: (d) => {
        const v = (n) => d.querySelector(`[name=${n}]`).value.trim();
        x.name = v('name') || x.name;
        x.ac = v('ac') === '' ? null : Number(v('ac'));
        const max = Number(v('maxHp')) || 0;
        if (max !== x.maxHp) { if (!x.maxHp) x.hp = max; x.maxHp = max; x.hp = Math.min(x.hp, max || x.hp); }
        save(); render();
      } },
    ],
    onMount: (d) => {
      d.querySelector('[data-m=dup]').onclick = () => {
        d.close();
        addCombatants({ name: x.base || x.name, initMod: x.initMod || 0, hp: x.maxHp, ac: x.ac, pc: false });
        render();
        toast('Added a copy with a fresh initiative roll');
      };
      d.querySelector('[data-m=remove]').onclick = () => {
        d.close();
        removeCombatant(x);
      };
    },
  });
}

function removeCombatant(x) {
  const c = cs();
  if (c.activeId === x.id) {
    const i = c.list.indexOf(x);
    const nextOne = c.list[i + 1] || c.list[0];
    c.activeId = nextOne && nextOne !== x ? nextOne.id : null;
  }
  c.list = c.list.filter((y) => y !== x);
  save();
  render();
  emit('turn');
}

function conditionPicker(x) {
  const draw = (d) => {
    d.querySelector('.cond-grid').innerHTML = ALL_STATUS.map((s) =>
      `<button type="button" class="chip ${x.conds.includes(s.name) ? 'on' : ''}" data-c="${esc(s.name)}">${esc(s.name)}</button>`).join('');
  };
  openSheet({
    title: `${x.name}: conditions`,
    html: '<p class="muted" style="margin-top:0">Tap to turn a condition on or off.</p><div class="cond-grid"></div>',
    actions: [{ label: 'Done', kind: 'primary' }],
    onMount: (d) => {
      draw(d);
      d.querySelector('.cond-grid').addEventListener('click', (e) => {
        const b = e.target.closest('[data-c]');
        if (!b) return;
        const n = b.dataset.c;
        x.conds = x.conds.includes(n) ? x.conds.filter((y) => y !== n) : [...x.conds, n];
        save();
        draw(d);
      });
    },
    onClose: render,
  });
}

function conditionInfo(x, name) {
  const s = ALL_STATUS.find((y) => y.name === name);
  openSheet({
    title: name,
    html: s ? `<ul style="padding-left:18px;margin:0">${s.text.map((t) => `<li style="margin:4px 0">${esc(t)}</li>`).join('')}</ul>` : '',
    actions: [
      { label: `Remove from ${x.name}`, kind: 'danger', onClick: () => { x.conds = x.conds.filter((y) => y !== name); save(); render(); } },
      { label: 'Close', kind: 'primary' },
    ],
  });
}

function endCombat() {
  openSheet({
    title: 'End combat',
    html: '<p>Clear the tracker for the next encounter?</p>',
    actions: [
      { label: 'Keep PCs', onClick: () => reset(true) },
      { label: 'Clear all', kind: 'danger', onClick: () => reset(false) },
    ],
  });
}

function reset(keepPCs) {
  const c = cs();
  c.list = keepPCs ? c.list.filter((x) => x.pc).map((x) => ({ ...x, conds: [] })) : [];
  c.round = 1;
  c.activeId = null;
  save();
  render();
  emit('turn');
}
