// Party tab (DM): open the table, see every player's status, and act on them.
import { activeGame, on } from './store.js';
import { esc, clamp, openSheet, toast, signed, closeSheet, sheetEl } from './ui.js';
import { pickItem, openWorkshop, itemDetailHTML } from './itempicker.js';
import { itemLine, iconHTML } from './items.js';
import * as Session from './session.js';
import { traitByKey, effectText } from './traits.js';
import { addCombatants } from './combat.js';
import { rollQuiet } from './dice.js';

let root = null;
let liveDraw = null; // redraws the open player sheet when their status changes

on('refresh', (v) => { if (v === 'party' && liveDraw && sheetEl.open) liveDraw(); });

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
}

const hpCls = (p) => (p <= 25 ? 'low' : p <= 50 ? 'mid' : '');

function playerCard(id, p) {
  const online = Session.isPlayerOnline(id);
  const pct = p.hp?.max ? clamp((p.hp.cur / p.hp.max) * 100, 0, 100) : 0;
  const last = p.rolls?.[0];
  const slotsLeft = (p.slots || []).reduce((a, s) => a + (s.max - s.used), 0);
  const slotsMax = (p.slots || []).reduce((a, s) => a + s.max, 0);
  return `
    <button class="player-card ${online ? '' : 'offline'}" data-player="${esc(id)}">
      <div class="pc-top">
        <span class="net-dot ${online ? 'on' : 'off'}"></span>
        <b>${esc(p.name || 'Unknown hero')}</b>
        <span class="pc-ac">AC ${esc(p.ac ?? '–')}</span>
      </div>
      <div class="pc-sub muted">${esc(p.race || '')} ${esc((p.cls || '').split(' (')[0])} ${p.level ? `· Lv ${p.level}` : ''} ${online ? `· ${Session.playerVia(id) === 'local' ? 'this device' : 'connected'}` : '· offline'}</div>
      ${p.hp ? `<div class="pc-hp"><div class="hpbar"><i style="width:${pct}%" class="${hpCls(pct)}"></i></div><span>${p.hp.cur}/${p.hp.max}${p.hp.temp ? ` +${p.hp.temp}` : ''}</span></div>` : ''}
      ${p.hp?.cur === 0 ? `<div class="pc-down">Down · saves ✓${p.death?.s || 0} ✗${p.death?.f || 0}</div>` : ''}
      <div class="chips pc-traits">${(p.traits || []).map((t) => {
        const d = traitByKey(t.key);
        return d ? `<span class="chip mini ${d.type} ${t.active ? 'on' : ''}">${esc(d.name)}</span>` : '';
      }).join('')}</div>
      <div class="pc-foot">
        ${last ? `<span>🎲 ${esc(last.label || last.expr)} <b>${last.total}</b>${last.surged ? ' <span class="surge-mark">✦</span>' : ''}</span>` : '<span class="muted">No rolls yet</span>'}
        ${slotsMax ? `<span class="muted">Slots ${slotsLeft}/${slotsMax}</span>` : ''}
      </div>
    </button>`;
}

export function render() {
  const g = activeGame();
  if (!g || g.role !== 'dm') { root.innerHTML = ''; return; }
  if (!g.room) {
    root.innerHTML = `
      <div class="create-hero">
        <h2>Your table</h2>
        <p class="muted">Open the table to get a code. Players type it into their own game (Scene → Join your DM’s table). Then you’ll see their heroes here, and their phones follow your scene and turns.</p>
      </div>
      <button class="btn primary block" data-act="open">🔗 Open table</button>
      ${partyList(g)}
      ${stashSection(g)}`;
    return;
  }
  const st = Session.tableStatus();
  const stText = {
    open: 'Open: players on this device and on other phones can join.',
    'local-only': 'Open on this device only. Other phones can’t reach it right now (no internet or the connection service is down).',
    'code-busy': 'Opening…',
  }[st] || 'Opening…';
  root.innerHTML = `
    <div class="card room-card">
      <div class="field"><span>Table code</span></div>
      <div class="room-code">${esc(g.room)}</div>
      <p class="muted" style="margin:6px 0 10px">${stText}</p>
      <button class="btn small danger" data-act="close">Close table</button>
    </div>

    <div class="card unstable-switch">
      <div class="grow"><b>✦ Unknown power</b><div class="muted small-note" style="margin-top:2px">${g.unstable ? 'On: every player roll pops up here while the dice roll. Tap Intervene to change it.' : 'Off: players’ rolls go straight through.'}</div></div>
      <button type="button" class="switch ${g.unstable ? 'on' : ''}" data-act="unstable" role="switch" aria-checked="${!!g.unstable}" aria-label="Unknown power"></button>
    </div>
    ${partyList(g)}
    ${stashSection(g)}`;
}

const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'];

function stashSection(g) {
  const st = Session.stash(g);
  const coins = Session.coinText(st.coins);
  return `
    <h3 class="section">DM stash <span class="hint">Taken items wait here · tap to send</span></h3>
    <div class="card list item-list">
      ${st.items.map((it) => `
        <button type="button" class="item-row" data-stash="${esc(it.sid)}">
          ${iconHTML(it)}
          <span class="grow"><b>${esc(it.name)}</b>${it.qty > 1 ? ` <span class="qty">×${it.qty}</span>` : ''}<small>${esc(itemLine(it))}</small></span>
          <span class="btn small">Send to…</span>
        </button>`).join('')}
      ${coins !== 'nothing' ? `<button type="button" class="item-row" data-act="stash-coins">${iconHTML({ id: 'coins' })}<span class="grow"><b>Coins</b><small>${esc(coins)}</small></span><span class="btn small">Send to…</span></button>` : ''}
      ${!st.items.length && coins === 'nothing' ? '<p class="muted center">Empty. Items you take from players land here, or prepare loot ahead of time.</p>' : ''}
    </div>
    <div class="row mt">
      <button class="btn grow" data-act="prep-loot">＋ Prepare loot</button>
      <button class="btn grow" data-act="workshop">✎ Item Workshop</button>
    </div>`;
}

/** Ask for an amount of each coin. */
function coinSheet({ title, actionLabel, max = null, onDone }) {
  openSheet({
    title,
    html: `<div class="grid5">${COINS.map((k) => `<label class="field"><span>${k.toUpperCase()}${max ? ` (${max[k] || 0})` : ''}</span><input type="number" inputmode="numeric" min="0" name="${k}" value=""></label>`).join('')}</div>`,
    actions: [{ label: 'Cancel' }, { label: actionLabel, kind: 'primary', onClick: (d) => {
      const out = {};
      for (const k of COINS) { const v = Math.max(0, parseInt(d.querySelector(`[name=${k}]`).value, 10) || 0); if (v) out[k] = v; }
      if (!Object.keys(out).length) { toast('Enter an amount'); return false; }
      setTimeout(() => onDone(out), 0);
    } }],
    onMount: (d) => d.querySelector('[name=gp]').focus(),
  });
}

/** Choose a connected player. */
function choosePlayer({ title, html = '', onPick }) {
  const g = activeGame();
  const ids = Object.keys(g.players).filter((id) => Session.isPlayerOnline(id));
  openSheet({
    title,
    html: `${html}<div class="field mt"><span>Send to</span></div>
      <div class="player-pick">${ids.map((id) => `<button type="button" class="btn block" data-to="${esc(id)}">${esc(g.players[id].name || 'Player')}</button>`).join('') || '<p class="muted center">No players connected right now.</p>'}</div>`,
    actions: [{ label: 'Cancel' }],
    onMount: (d) => d.querySelector('form').addEventListener('click', (e) => {
      const b = e.target.closest('[data-to]');
      if (b && onPick(b.dataset.to, d) !== false) closeSheet();
    }),
  });
}

function stashItemSheet(sid) {
  const g = activeGame();
  const it = Session.stash(g).items.find((x) => x.sid === sid);
  if (!it) return;
  let qty = it.qty;
  choosePlayer({
    title: it.name,
    html: `${itemDetailHTML(it)}
      ${it.qty > 1 ? `<div class="row mt"><span class="grow muted">How many</span><div class="stepper"><button type="button" data-sq="-1">−</button><output id="sq">${qty}</output><button type="button" data-sq="1">+</button></div></div>` : ''}
      <button type="button" class="btn small danger mt" data-discard>Throw away</button>`,
    onPick: (to) => {
      if (Session.sendFromStash(to, sid, qty)) toast(`Sent ${it.name}${qty > 1 ? ` ×${qty}` : ''} to ${g.players[to].name}`);
    },
  });
  sheetEl.querySelector('form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sq],[data-discard]');
    if (!b) return;
    if ('discard' in b.dataset) { Session.discardFromStash(sid); closeSheet(); return; }
    qty = Math.max(1, Math.min(it.qty, qty + +b.dataset.sq));
    sheetEl.querySelector('#sq').textContent = qty;
  });
}

function partyList(g) {
  const ids = Object.keys(g.players || {}).sort((a, b) => Session.isPlayerOnline(b) - Session.isPlayerOnline(a));
  return `
    <h3 class="section">Players <span class="hint">${ids.filter((id) => Session.isPlayerOnline(id)).length} connected</span></h3>
    ${ids.length ? `<div class="player-list">${ids.map((id) => playerCard(id, g.players[id])).join('')}</div>`
      : '<div class="card"><p class="muted center" style="margin:0">No players yet. Share the table code.</p></div>'}`;
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.act === 'open') { Session.openTable(); return; }
  if (t.dataset.act === 'close') { Session.closeTable(); toast('Table closed'); return; }
  if (t.dataset.act === 'unstable') { Session.setUnstable(!activeGame().unstable); toast(activeGame().unstable ? '✦ Unknown power is on for everyone' : 'Unknown power is off'); return; }
  if (t.dataset.player) playerSheet(t.dataset.player);
  if (t.dataset.stash) stashItemSheet(t.dataset.stash);
  if (t.dataset.act === 'workshop') openWorkshop();
  if (t.dataset.act === 'prep-loot') pickItem({ title: 'Prepare loot', actionLabel: 'Put in stash', onPick: (def, qty) => { Session.addToStash(def, qty); toast(`${def.name} is in your stash`); } });
  if (t.dataset.act === 'stash-coins') {
    const st = Session.stash().coins;
    coinSheet({ title: 'Send coins from stash', actionLabel: 'Next', max: st, onDone: (coins) => choosePlayer({ title: `Send ${Session.coinText(coins)}`, onPick: (to) => { if (Session.sendStashCoins(to, coins)) toast(`Sent ${Session.coinText(coins)} to ${activeGame().players[to].name}`); } }) });
  }
}

/* ---------- One player ---------- */

function playerSheet(id) {
  const g = activeGame();
  const draw = (d) => {
    const p = g.players[id];
    if (!p) { d.close(); return; }
    const online = Session.isPlayerOnline(id);
    const inCombat = g.combat.list.some((x) => x.clientId === id);
    d.querySelector('.sheet-head h2').textContent = p.name || 'Player';
    d.querySelector('#pl-body').innerHTML = `
      <p class="sb-meta" style="margin-bottom:8px">${esc(p.race || '')} ${esc(p.cls || '')} · Level ${p.level || '?'} · ${online ? '<span style="color:#9be3b2">connected</span>' : 'offline'}</p>
      <div class="grid3 preset-stats">
        <div><span>HP</span><b>${p.hp ? `${p.hp.cur}/${p.hp.max}` : '–'}</b></div>
        <div><span>AC</span><b>${esc(p.ac ?? '–')}</b></div>
        <div><span>Init</span><b>${p.initMod !== undefined ? signed(p.initMod) : '–'}</b></div>
      </div>

      <h3 class="section">Traits <span class="hint">Trigger it on their phone</span></h3>
      <div class="card list traits-card">
        ${(p.traits || []).map((t) => {
          const def = traitByKey(t.key);
          if (!def) return '';
          return `<div class="trait ${def.type} ${t.active ? 'active' : ''}">
            <div class="trait-main">
              <div class="trait-name"><span class="tag ${def.type}">${def.type === 'virtue' ? 'Virtue' : 'Flaw'}</span> <b>${esc(def.name)}</b></div>
              <div class="trait-text"><span class="muted">When:</span> ${esc(def.trigger)}</div>
              <div class="trait-text"><span class="muted">Effect:</span> ${esc(effectText(def))}</div>
            </div>
            <button type="button" class="btn small trait-toggle ${t.active ? 'on' : ''}" data-trait="${t.key}" ${online ? '' : 'disabled'}>${t.active ? 'Turn off' : 'Trigger'}</button>
          </div>`;
        }).join('') || '<p class="muted center">No traits.</p>'}
      </div>

      <h3 class="section">Equipment <span class="hint">Take sends it to your stash</span></h3>
      <div class="card list item-list">
        ${(p.items || []).map((it) => `
          <div class="item-row ${it.equipped ? 'equipped' : ''}">
            ${iconHTML(it)}
            <span class="grow"><b>${esc(it.name)}</b>${it.qty > 1 ? ` <span class="qty">×${it.qty}</span>` : ''}${it.equipped ? ' <span class="tag">equipped</span>' : ''}<small>${esc(it.line || '')}</small></span>
            <button type="button" class="btn small" data-take="${esc(it.uid)}" ${online ? '' : 'disabled'}>Take</button>
          </div>`).join('') || '<p class="muted center">No items.</p>'}
      </div>
      <button type="button" class="btn primary block mt" data-m="give" ${online ? '' : 'disabled'}>🎁 Give item</button>
      <div class="row mt">
        <span class="grow muted">Coins: ${esc(Session.coinText(p.coins))}</span>
        <button type="button" class="btn small" data-m="give-coins" ${online ? '' : 'disabled'}>Give</button>
        <button type="button" class="btn small" data-m="take-coins" ${online ? '' : 'disabled'}>Take</button>
      </div>

      <h3 class="section">Combat</h3>
      <button type="button" class="btn block" data-m="combat" ${inCombat ? 'disabled' : ''}>${inCombat ? 'Already in combat' : '⚔ Add to combat (roll initiative)'}</button>

      <h3 class="section">Recent rolls</h3>
      <div class="card list">
        ${(p.rolls || []).slice(0, 8).map((r) => `<div class="li"><div class="li-main" style="cursor:default"><span>${esc(r.label || r.expr)}${r.surged ? ` <span class="surge-mark">✦ changed${r.realTotal !== undefined ? ` (rolled ${r.realTotal})` : ''}</span>` : ''}<small>${esc(r.expr)}${r.faces?.length ? ` [${r.faces.join(', ')}]` : ''}${r.notes?.length ? ` · ${esc(r.notes.join(', '))}` : ''}</small></span><b>${r.total}</b></div></div>`).join('') || '<p class="muted center">No rolls yet.</p>'}
      </div>
      <button type="button" class="btn small block mt danger" data-m="forget">Remove from list</button>`;
  };

  openSheet({
    title: 'Player',
    html: '<div id="pl-body"></div>',
    onClose: () => { liveDraw = null; },
    onMount: (d) => {
      liveDraw = () => draw(d);
      draw(d);
      d.querySelector('#pl-body').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const p = g.players[id];
        if (b.dataset.take) {
          const it = p.items.find((x) => x.uid === b.dataset.take);
          if (it.qty > 1) return takeQty(id, it);
          Session.takeItem(id, it.uid, 1);
          return;
        } else if (b.dataset.m === 'give') {
          return pickItem({ title: `Give to ${p.name}`, actionLabel: 'Give', onPick: (def, qty) => { if (Session.giveItem(id, def, qty)) toast(`Gave ${def.name}${qty > 1 ? ` ×${qty}` : ''} to ${p.name}`); } });
        } else if (b.dataset.m === 'give-coins') {
          return coinSheet({ title: `Give coins to ${p.name}`, actionLabel: 'Give', onDone: (coins) => { if (Session.giveCoins(id, coins)) toast(`Gave ${Session.coinText(coins)} to ${p.name}`); } });
        } else if (b.dataset.m === 'take-coins') {
          return coinSheet({ title: `Take coins from ${p.name}`, actionLabel: 'Take', max: p.coins, onDone: (coins) => Session.takeCoins(id, coins) });
        } else if (b.dataset.trait) {
          const tr = p.traits.find((x) => x.key === b.dataset.trait);
          Session.triggerTrait(id, tr.key, !tr.active);

        } else if (b.dataset.m === 'combat') {
          const im = Number(p.initMod) || 0;
          const init = rollQuiet(`1d20${im ? signed(im) : ''}`).total;
          addCombatants({ name: p.name, init, initMod: im, hp: p.hp?.max || 0, ac: p.ac, pc: true, clientId: id });
          const added = g.combat.list.find((x) => x.clientId === id);
          if (added && p.hp) added.hp = p.hp.cur;
          toast(`${p.name} joins combat with initiative ${init}`);
        } else if (b.dataset.m === 'forget') {
          Session.forgetPlayer(id);
          d.close();
          return;
        }
        draw(d);
      });
    },
  });
}

/** Take some of a stack. */
function takeQty(id, it) {
  let qty = it.qty;
  openSheet({
    title: `Take ${it.name}`,
    html: `<div class="row" style="justify-content:center"><div class="stepper"><button type="button" data-q="-1">−</button><output id="tq">${qty}</output><button type="button" data-q="1">+</button></div></div><p class="muted center">They have ${it.qty}.</p>`,
    actions: [{ label: 'Cancel' }, { label: 'Take', kind: 'primary', onClick: () => { Session.takeItem(id, it.uid, qty); } }],
    onMount: (d) => d.querySelector('form').addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      qty = Math.max(1, Math.min(it.qty, qty + +b.dataset.q));
      d.querySelector('#tq').textContent = qty;
    }),
  });
}
