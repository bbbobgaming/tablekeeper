// Rules reference tab: offline conditions + quick reference, online SRD spells and monsters.
import { esc, signed, openSheet, promptNumber, toast } from './ui.js';
import { CONDITIONS, QUICK_REF } from './srd.js';
import { addCombatants } from './combat.js';
import { activeGame } from './store.js';

const API = 'https://www.dnd5eapi.co';
const SEGS = [['conditions', 'Conditions'], ['spells', 'Spells'], ['monsters', 'Monsters'], ['quick', 'Quick ref']];

let root = null;
let seg = 'conditions';
let query = '';
const index = { spells: null, monsters: null };
const memo = new Map();

/* ---------- Data ---------- */

async function getJSON(path) {
  if (memo.has(path)) return memo.get(path);
  const res = await fetch(API + path);
  if (!res.ok) throw new Error(res.status === 404 ? 'notfound' : `HTTP ${res.status}`);
  const json = await res.json();
  memo.set(path, json);
  return json;
}

async function loadIndex(kind) {
  if (index[kind]) return index[kind];
  const key = `tablekeeper.idx.${kind}`;
  try {
    const cached = JSON.parse(localStorage.getItem(key));
    if (cached?.length) { index[kind] = cached; return cached; }
  } catch { /* ignore */ }
  const json = await getJSON(`/api/2014/${kind}`);
  index[kind] = json.results.map((r) => ({ name: r.name, url: r.url }));
  try { localStorage.setItem(key, JSON.stringify(index[kind])); } catch { /* storage full */ }
  return index[kind];
}

const slug = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mod = (score) => Math.floor((score - 10) / 2);
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th'}`;

/* ---------- Text formatting (SRD text uses light markdown and pipe tables) ---------- */

function inline(s) {
  return esc(s)
    .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>');
}

function paragraphs(lines = []) {
  const out = [];
  let table = [];
  const flush = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !/^\|[\s|:-]+\|?$/.test(r)); // drop the |---|---| separator row
    out.push(`<table>${rows.map((r, i) => {
      const cells = r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      const tag = i === 0 ? 'th' : 'td';
      return `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
    }).join('')}</table>`);
    table = [];
  };
  for (const raw of lines) {
    for (const line of String(raw).split('\n')) {
      if (line.trim().startsWith('|')) { table.push(line.trim()); continue; }
      flush();
      if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    }
  }
  flush();
  return out.join('');
}

/* ---------- View ---------- */

export function init(el) {
  root = el;
  root.addEventListener('click', onClick);
  root.addEventListener('input', (e) => {
    if (e.target.id === 'rules-q') { query = e.target.value; renderList(); }
  });
}

export function render() {
  const label = SEGS.find((s) => s[0] === seg)[1].toLowerCase();
  root.innerHTML = `
    <div class="seg">${SEGS.map(([k, l]) => `<button data-seg="${k}" class="${seg === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <input id="rules-q" type="search" placeholder="Search ${label}…" value="${esc(query)}" autocomplete="off" enterkeyhint="search">
    <div id="rules-list" class="mt"></div>
    <p class="attrib">Rules text summarised from the System Reference Document 5.1 by Wizards of the Coast, licensed under
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC-BY-4.0</a>.
      Spells and monsters come from the free <a href="https://www.dnd5eapi.co" target="_blank" rel="noopener">D&amp;D 5e SRD API</a>.
      Tablekeeper is an unofficial fan tool.</p>`;
  renderList();
}

function matches(q, ...texts) {
  return !q || texts.some((t) => t.toLowerCase().includes(q));
}

async function renderList() {
  const box = root.querySelector('#rules-list');
  if (!box) return;
  const q = query.trim().toLowerCase();

  if (seg === 'conditions') {
    const list = CONDITIONS.filter((c) => matches(q, c.name, c.text.join(' ')));
    box.innerHTML = list.length ? list.map((c) => `
      <div class="card rule-card"><h4>${esc(c.name)}</h4><ul>${c.text.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')
      : '<div class="empty">No matching conditions.</div>';
    return;
  }

  if (seg === 'quick') {
    const blocks = QUICK_REF.map((b) => {
      if (b.table) {
        const rows = b.table.filter((r) => matches(q, b.title, ...r));
        return rows.length ? `<div class="card rule-card"><h4>${esc(b.title)}</h4><table class="rule-table">${rows.map((r) => `<tr><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td></tr>`).join('')}</table></div>` : '';
      }
      const items = b.items.filter((i) => matches(q, b.title, ...i));
      return items.length ? `<div class="card rule-card"><h4>${esc(b.title)}</h4><ul>${items.map(([k, v]) => `<li><b>${esc(k)}.</b> ${esc(v)}</li>`).join('')}</ul></div>` : '';
    }).join('');
    box.innerHTML = blocks || '<div class="empty">Nothing matches that search.</div>';
    return;
  }

  const kind = seg;
  if (!index[kind]) box.innerHTML = '<div class="loading">Loading the SRD list…</div>';
  try {
    const list = await loadIndex(kind);
    if (seg !== kind) return;
    const hits = list.filter((x) => matches(q, x.name));
    const shown = hits.slice(0, 150);
    box.innerHTML = hits.length ? `
      <div class="card list">${shown.map((x) => `<button class="li li-main" data-open="${esc(x.url)}"><span>${esc(x.name)}</span><span class="chev">›</span></button>`).join('')}</div>
      ${hits.length > shown.length ? `<p class="muted center">Showing ${shown.length} of ${hits.length}. Type to narrow it down.</p>` : `<p class="muted center">${hits.length} ${kind}</p>`}`
      : `<div class="empty">No ${kind} match “${esc(query)}”. The free SRD has only part of the official books.</div>`;
  } catch {
    if (seg !== kind) return;
    box.innerHTML = `<div class="empty"><p>Couldn't reach the SRD database. Spells and monsters need a connection the first time. Anything you've already opened stays available offline.</p><button class="btn" data-act="retry">Try again</button></div>`;
  }
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.seg) {
    seg = t.dataset.seg;
    query = '';
    render();
  } else if (t.dataset.open) {
    openEntry(t.dataset.open);
  } else if (t.dataset.act === 'retry') {
    renderList();
  }
}

async function openEntry(url) {
  openSheet({ title: 'Loading…', html: '<div class="loading">Loading…</div>' });
  try {
    const data = await getJSON(url);
    if (url.includes('/spells/')) showSpell(data);
    else showMonster(data);
  } catch {
    openSheet({ title: 'Offline', html: "<p>Couldn't load this entry. Check your connection and try again.</p>", actions: [{ label: 'OK', kind: 'primary' }] });
  }
}

/** Used by the character sheet: look a spell up by its name. */
export async function showSpellByName(name) {
  openSheet({ title: name, html: '<div class="loading">Looking it up…</div>' });
  try {
    let url = `/api/2014/spells/${slug(name)}`;
    try {
      const list = await loadIndex('spells');
      const hit = list.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
      if (hit) url = hit.url;
    } catch { /* fall back to slug */ }
    showSpell(await getJSON(url));
  } catch (e) {
    openSheet({
      title: name,
      html: e.message === 'notfound'
        ? '<p>This spell isn’t in the free SRD, so there’s no description for it. Your book has the details.</p>'
        : "<p>Couldn't reach the SRD database. Check your connection.</p>",
      actions: [{ label: 'OK', kind: 'primary' }],
    });
  }
}

/** For the monster book: the SRD monster list, and one monster's full data. */
export const srdMonsterList = () => loadIndex('monsters');
export const srdMonster = (url) => getJSON(url);

/** Used by the combat tab: jump to the monster list. */
export function openMonsterSearch() {
  seg = 'monsters';
  query = '';
  location.hash = '#rules';
  if (document.body.dataset.view === 'rules') render();
  setTimeout(() => root.querySelector('#rules-q')?.focus(), 50);
}

function showSpell(s) {
  const lvl = s.level === 0 ? `${s.school?.name || ''} cantrip` : `${ordinal(s.level)}-level ${(s.school?.name || '').toLowerCase()}`;
  openSheet({
    title: s.name,
    html: `
      <p class="sb-meta">${esc(lvl)}${s.ritual ? ' (ritual)' : ''}</p>
      <dl class="sb-props">
        <dt>Casting time</dt><dd>${esc(s.casting_time)}</dd>
        <dt>Range</dt><dd>${esc(s.range)}</dd>
        <dt>Components</dt><dd>${esc((s.components || []).join(', '))}${s.material ? ` <span class="muted">(${esc(s.material)})</span>` : ''}</dd>
        <dt>Duration</dt><dd>${s.concentration ? 'Concentration, ' : ''}${esc(s.duration)}</dd>
        ${s.classes?.length ? `<dt>Classes</dt><dd>${esc(s.classes.map((c) => c.name).join(', '))}</dd>` : ''}
      </dl>
      <div class="sb-desc">${paragraphs(s.desc)}</div>
      ${s.higher_level?.length ? `<div class="sb-desc"><p><b><i>At higher levels.</i></b></p>${paragraphs(s.higher_level)}</div>` : ''}`,
  });
}

function rollButtons(a) {
  const btns = [];
  if (typeof a.attack_bonus === 'number') {
    btns.push(`<button type="button" class="btn small" data-roll="1d20${signed(a.attack_bonus)}" data-label="${esc(a.name)}: to hit">Hit ${signed(a.attack_bonus)}</button>`);
  }
  for (const d of a.damage || []) {
    if (d.damage_dice) {
      btns.push(`<button type="button" class="btn small" data-roll="${esc(d.damage_dice.replace(/\s+/g, ''))}" data-label="${esc(a.name)}: ${esc(d.damage_type?.name || 'damage')}" data-nomode="1">${esc(d.damage_dice)} ${esc(d.damage_type?.name?.toLowerCase() || '')}</button>`);
    }
  }
  return btns.length ? `<div class="sb-rolls">${btns.join('')}</div>` : '';
}

function actionBlock(title, list) {
  if (!list?.length) return '';
  return `<h3 class="sb-h">${title}</h3>${list.map((a) => `
    <div class="sb-action">
      <p><b><i>${esc(a.name)}${a.usage ? ` (${esc(usageText(a.usage))})` : ''}.</i></b> ${inline(a.desc || '')}</p>
      ${rollButtons(a)}
    </div>`).join('')}`;
}

function usageText(u) {
  if (u.type === 'recharge on roll') return `Recharge ${u.min_value}–6`;
  if (u.type === 'per day') return `${u.times}/Day`;
  return u.type || '';
}

function showMonster(m) {
  const ac = Array.isArray(m.armor_class) ? m.armor_class[0] : { value: m.armor_class };
  const speed = Object.entries(m.speed || {}).map(([k, v]) => (k === 'walk' ? v : `${k} ${v}`)).join(', ');
  const saves = (m.proficiencies || []).filter((p) => p.proficiency.name.startsWith('Saving Throw')).map((p) => `${p.proficiency.name.split(': ')[1]} ${signed(p.value)}`);
  const skills = (m.proficiencies || []).filter((p) => p.proficiency.name.startsWith('Skill')).map((p) => `${p.proficiency.name.split(': ')[1]} ${signed(p.value)}`);
  const senses = Object.entries(m.senses || {}).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ');
  const listStr = (a) => (a || []).map((x) => (typeof x === 'string' ? x : x.name)).join(', ');
  const ab = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

  openSheet({
    title: m.name,
    html: `
      <p class="sb-meta">${esc(m.size)} ${esc(m.type)}${m.subtype ? ` (${esc(m.subtype)})` : ''}, ${esc(m.alignment)}</p>
      <dl class="sb-props">
        <dt>Armor class</dt><dd>${esc(ac.value)}${ac.type ? ` <span class="muted">(${esc(ac.type)})</span>` : ''}</dd>
        <dt>Hit points</dt><dd>${esc(m.hit_points)} <span class="muted">(${esc(m.hit_points_roll || m.hit_dice)})</span></dd>
        <dt>Speed</dt><dd>${esc(speed)}</dd>
      </dl>
      <div class="sb-abil">${ab.map((a) => `<div><span>${a.slice(0, 3).toUpperCase()}</span><b>${m[a]}</b> <small class="muted">(${signed(mod(m[a]))})</small></div>`).join('')}</div>
      <dl class="sb-props">
        ${saves.length ? `<dt>Saves</dt><dd>${esc(saves.join(', '))}</dd>` : ''}
        ${skills.length ? `<dt>Skills</dt><dd>${esc(skills.join(', '))}</dd>` : ''}
        ${m.damage_vulnerabilities?.length ? `<dt>Vulnerable</dt><dd>${esc(listStr(m.damage_vulnerabilities))}</dd>` : ''}
        ${m.damage_resistances?.length ? `<dt>Resists</dt><dd>${esc(listStr(m.damage_resistances))}</dd>` : ''}
        ${m.damage_immunities?.length ? `<dt>Immune</dt><dd>${esc(listStr(m.damage_immunities))}</dd>` : ''}
        ${m.condition_immunities?.length ? `<dt>Cond. immune</dt><dd>${esc(listStr(m.condition_immunities))}</dd>` : ''}
        ${senses ? `<dt>Senses</dt><dd>${esc(senses)}</dd>` : ''}
        <dt>Languages</dt><dd>${esc(m.languages || '–')}</dd>
        <dt>Challenge</dt><dd>${esc(m.challenge_rating)} <span class="muted">(${esc(m.xp)} XP)</span></dd>
      </dl>
      ${actionBlock('Traits', m.special_abilities)}
      ${actionBlock('Actions', m.actions)}
      ${actionBlock('Reactions', m.reactions)}
      ${actionBlock('Legendary actions', m.legendary_actions)}`,
    actions: activeGame()?.role !== 'dm' ? [{ label: 'Close', kind: 'primary' }] : [
      { label: 'Close' },
      { label: 'Add to combat', kind: 'primary', onClick: () => {
        setTimeout(async () => {
          const n = await promptNumber(`Add ${m.name}`, { label: 'How many?', value: 1, okLabel: 'Add' });
          if (!n || n < 1) return;
          addCombatants({ name: m.name, count: n, initMod: mod(m.dexterity), hp: m.hit_points, ac: ac.value });
          toast(`Added ${n} × ${m.name} to combat`);
        }, 0);
      } },
    ],
  });
}
