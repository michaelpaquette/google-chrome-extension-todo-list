(() => {
'use strict';

/* ================= State ================= */
const KEY = 'momentum-todo-v1';
// must match the names in THEMES, in order (THEMES itself is defined after state loads)
const THEME_V = 3;
const THEME_ORDER = ['Alpine','Dracula','Nord','Tokyo Night','High Contrast','Aloha','Daywalker','Predator','Terminator','Chuck Norris'];
const OLD_THEME_ORDER = {
  1: ['Dawn','Alpine','Forest','Dusk','Night','Desert','Ocean','Dracula','Nord','Tokyo Night','Darcula','High Contrast','Aloha','Daywalker'],
  2: ['Alpine','Forest','Desert','Ocean','Dracula','Nord','Tokyo Night','Darcula','High Contrast','Aloha','Daywalker','Predator','Terminator','Chuck Norris'],
};
const DEFAULT = () => ({
  tasks: [],
  cats: [{id:'today',name:'Today'},{id:'work',name:'Work'},{id:'followup',name:'Follow-up'}],
  theme: 0, themeV: THEME_V, auto: true, name: '', h24: false, docked: false,
  cat: 'all', status: 'active'
});
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function normalize(d) {
  const base = DEFAULT();
  if (!d || typeof d !== 'object') return base;
  const s = Object.assign(base, d);
  // the fixed theme list changed: remap an older saved index by name (gone → back to Auto)
  if (d.themeV !== THEME_V) {
    const old = (OLD_THEME_ORDER[d.themeV] || OLD_THEME_ORDER[1])[Number(d.theme) || 0];
    const i = THEME_ORDER.indexOf(old);
    if (i < 0) { s.theme = 0; s.auto = true; } else s.theme = i;
    s.themeV = THEME_V;
  }
  s.cats = Array.isArray(s.cats) ? s.cats.filter(c => c && c.id && typeof c.name === 'string') : base.cats;
  s.tasks = Array.isArray(s.tasks) ? s.tasks.filter(t => t && typeof t.text === 'string').map(t => ({
    id: t.id || uid(), text: t.text, done: !!t.done,
    cat: s.cats.some(c => c.id === t.cat) ? t.cat : null, created: t.created || Date.now()
  })) : [];
  if (s.cat !== 'all' && !s.cats.some(c => c.id === s.cat)) s.cat = 'all';
  if (!['active','done','all'].includes(s.status)) s.status = 'active';
  s.auto = s.auto !== false;
  return s;
}
function load() {
  try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return DEFAULT(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
let S = load();

/* ================= Helpers ================= */
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
};
const svgIcon = d => { const w = document.createElement('span'); w.innerHTML = `<svg viewBox="0 0 24 24">${d}</svg>`; return w.firstChild; };
const ICON_EDIT = '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>';
const ICON_X = '<path d="M6 6l12 12M18 6L6 18"/>';
const catName = id => (S.cats.find(c => c.id === id) || {}).name;

/* ---- links: [name](url) shows as "name"; bare URLs show as their host ---- */
const LINK_RE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\b((?:https?:\/\/|www\.)[^\s<]*[^\s<.,;:!?)\]'"])/gi;
function safeUrl(u) {
  if (/^(https?:|mailto:)/i.test(u)) return u;
  if (/^[\w-]+(\.[\w-]+)+/.test(u)) return 'https://' + u;
  return null;
}
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
function richText(node, text) {
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    const href = safeUrl(m[2] || m[3]);
    if (!href) continue;
    if (m.index > last) node.append(text.slice(last, m.index));
    const a = el('a', {href, target: '_blank', rel: 'noopener noreferrer', title: href, draggable: false,
      textContent: m[1] || hostOf(href)});
    a.addEventListener('dblclick', e => e.stopPropagation());
    node.append(a);
    last = m.index + m[0].length;
  }
  if (last < text.length) node.append(text.slice(last));
  return node;
}
const autoGrow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = el('textarea', {value: text}); ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove(); return ok;
  }
}

/* ================= Themes (offline SVG scenes) ================= */
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// lumpy tree-canopy ridge (closed shape, same form as the default ridges)
function canopy(seed, base, amp) {
  const r = rng(seed); let x = 0, d = `M0 ${base}`;
  while (x < 1440) {
    const w = 40 + r() * 80, h = amp * (.4 + r() * .6);
    d += ` Q${(x + w / 2).toFixed(0)} ${(base - h * 2).toFixed(0)} ${(x + w).toFixed(0)} ${(base - r() * amp * .3).toFixed(0)}`;
    x += w;
  }
  return d + ' V900 H0Z';
}
// Dawn, Dusk and Night live only inside Auto (see DAY_KEYS), not in the fixed rotation
const DAWN  = {sky:['#f6a57f','#f4c7a1','#fbe3c5'], sun:'#fff3d6', layers:['#c98b8f','#9a6378','#5d3b57']};
const DUSK  = {sky:['#2e2a5a','#7b4f8e','#e3878a'], sun:'#ffc7a1', layers:['#6d4a7a','#43305a','#1f1736']};
const NIGHT = {sky:['#070b1f','#18234a','#33406e'], sun:'#f2f0e1', sunY:200, layers:['#2b3660','#1a2245','#0b1028']};
const THEMES = [
  {name:'Alpine', sky:['#4f86c6','#86b4dc','#cfe3ef'], sun:'#ffffff', sunY:300, layers:['#8aa7c4','#56789c','#2c4766'], snow:true},
  // dark-mode classics
  {name:'Dracula', sky:['#191a21','#282a36','#44475a'], sun:'#bd93f9', sunY:220, layers:['#6272a4','#44475a','#21222c'], stars:true},
  {name:'Nord',    sky:['#1f232b','#2e3440','#4c566a'], sun:'#88c0d0', sunY:190, layers:['#5e81ac','#3b4252','#2a2f3a'], stars:true, snow:'#d8dee9', aurora:['#a3be8c','#88c0d0','#b48ead']},
  {name:'Tokyo Night', sky:['#0f0f17','#1a1b26','#414868'], sun:'#c0caf5', sunY:180, layers:['#292e42','#16161e','#1a1b26'], stars:true, water:true,
    city:{fill:'#1f2335', lights:['#e0af68','#7aa2f7','#bb9af7','#7dcfff']}, mid:'M0 700 H1440 V900 H0Z'},
  {name:'High Contrast', sky:['#000000','#000000','#000000'], sun:'#ffff00', sunY:210, layers:['#000000','#000000','#000000'], stars:true,
    strokes:['#ffffff','#00ffff','#ffff00'], strokeW:4},
  // fun ones
  {name:'Aloha', sky:['#ff6f91','#ff9671','#ffc75f'], sun:'#fff1b8', sunY:600, layers:['#6b3f7a','#1d7a8c','#c98a5e'],
    far:'M0 640 L140 628 C260 600 340 520 430 470 L470 462 L500 478 L540 458 L580 470 C660 520 760 600 880 632 L1440 640 V900 H0Z',
    mid:'M0 640 H1440 V900 H0Z', near:'M0 805 C300 770 600 792 900 806 C1150 818 1300 790 1440 796 V900 H0Z',
    glitter:true, palms:'#2a1530'},
  {name:'Daywalker', sky:['#030000','#1f0205','#5c0710'], sun:'#c8101b', sunY:250, layers:['#2a0508','#0d0203','#050101'],
    city:{fill:'#120304', lights:['#ff2a2a','#8a0b10','#d9d9d9'], density:.1}, mid:'M0 700 H1440 V900 H0Z', rain:'#b0101a'},
  // steamy jungle: misty canopy, vines, a waterfall, a fallen log over a ravine, a heavy gun left on the bank
  {name:'Predator', sky:['#0f2a24','#2f5a46','#9bb89a'], sun:'#f4f1d0', sunY:230, layers:['#2b5440','#173a2a','#0b1f15'],
    far:canopy(31, 520, 70), mid:canopy(47, 620, 60),
    near:'M0 700 C160 688 320 708 480 700 L545 712 L575 900 H0Z M865 712 L905 700 C1060 690 1260 706 1440 698 V900 H835Z',
    jungle:true},
  // night-time future war: steel-blue smoke, fires on the horizon, ruined skyline, red HUD
  {name:'Terminator', sky:['#04070c','#0e1c2c','#3a2a2e'], sun:'#ff2b1a', sunY:330, layers:['#1b2633','#0f161f','#070a0e'],
    city:{fill:'#0b1118', lights:['#ff2b1a','#ff2b1a','#9fb3c8'], density:.05}, mid:'M0 700 H1440 V900 H0Z', hud:'#ff2b1a'},
  // Texas sundown over the mesas, with rotating programmer Chuck Norris facts
  {name:'Chuck Norris', sky:['#3b1d0f','#a8431c','#f2a34a'], sun:'#ffd27a', sunY:520, layers:['#7a3b22','#4a2416','#1e0f09'],
    far:'M0 600 L120 600 L150 470 L330 470 L360 600 L700 600 L730 520 L820 515 L850 600 L1100 600 L1125 430 L1300 430 L1330 600 L1440 600 V900 H0Z',
    quotes:true},
];
/* ---- rotating quotes (themes with quotes:true): three on screen, one swaps every 8 s ---- */
const quoteBox = {timer: 0, deck: [], slot: 0};
function nextQuote() {
  const all = window.CHUCK_QUOTES || [];
  if (!quoteBox.deck.length) quoteBox.deck = all.map((_, i) => i).sort(() => Math.random() - .5);
  const shown = [...$('#quotes').children].map(n => n.textContent);
  let q; do { q = all[quoteBox.deck.pop()]; } while (shown.includes(q) && quoteBox.deck.length);
  return q || '';
}
function setQuotes(on) {
  const box = $('#quotes');
  if (!on) { clearInterval(quoteBox.timer); quoteBox.timer = 0; box.replaceChildren(); return; }
  if (quoteBox.timer) return;
  box.replaceChildren(); for (let i = 0; i < 3; i++) box.append(el('div', {className: 'q'}, nextQuote()));
  quoteBox.timer = setInterval(() => {
    if (document.hidden) return;
    const n = box.children[quoteBox.slot++ % 3]; n.classList.add('out');
    setTimeout(() => { n.textContent = nextQuote(); n.classList.remove('out'); }, 650);
  }, 8000);
}
let starsSVG = '';
(function makeStars() {
  let s = ''; let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 140; i++) s += `<circle cx="${(r()*1440).toFixed(0)}" cy="${(r()*520).toFixed(0)}" r="${(r()*1.4+.3).toFixed(2)}" fill="#fff" opacity="${(r()*.7+.2).toFixed(2)}"/>`;
  starsSVG = s;
})();
function hudSVG(c) {
  let s = '';
  for (let y = 0; y < 900; y += 4) s += `<rect y="${y}" width="1440" height="1"/>`;
  const br = (x, y, sx, sy) => `<path d="M${x} ${y + 60 * sy} V${y} H${x + 60 * sx}"/>`;
  return `<g fill="${c}" opacity=".06">${s}</g>
    <g stroke="${c}" stroke-width="2" fill="none" opacity=".35">${br(40, 40, 1, 1)}${br(1400, 40, -1, 1)}${br(40, 860, 1, -1)}${br(1400, 860, -1, -1)}</g>`;
}
/* ---- Predator jungle pieces (drawn behind and in front of the near ground) ---- */
function jungleBack() {
  const r = rng(71); let trunks = '', fall = '';
  for (const [x, w] of [[90, 46], [300, 30], [430, 22], [1010, 26], [1160, 38], [1360, 52]])
    trunks += `<path d="M${x} 900 C${x + 8} 600 ${x - 10} 300 ${x + 4} 0 H${x + w} C${x + w - 14} 300 ${x + w + 6} 600 ${x + w + 10} 900Z"/>`;
  for (let i = 0; i < 26; i++) {
    const x = 672 + r() * 86, y = 480 + r() * 280, l = 40 + r() * 140;
    fall += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(2 + r() * 4).toFixed(1)}" height="${l.toFixed(0)}" rx="2" opacity="${(r() * .5 + .3).toFixed(2)}"/>`;
  }
  return `<g fill="#f4f1d0" opacity=".07"><path d="M980 0 L1080 0 L700 900 L520 900Z"/><path d="M1120 0 L1170 0 L980 900 L880 900Z"/><path d="M820 0 L860 0 L330 900 L240 900Z"/></g>
    <g fill="#0f2419" opacity=".9">${trunks}</g>
    <path d="M560 700 C590 600 620 520 650 500 L690 470 L760 476 L800 520 C830 580 850 650 870 700Z" fill="#1d3328"/>
    <path d="M520 700 L880 700 L860 900 L560 900Z" fill="#061009"/>
    <rect x="668" y="480" width="96" height="420" fill="#8fb7a8" opacity=".35"/>
    <g fill="#e2f1ea">${fall}</g>
    <ellipse cx="716" cy="760" rx="150" ry="40" fill="#e2f1ea" opacity=".28"/>`;
}
function jungleFront() {
  const r = rng(89); let vines = '', ferns = '';
  for (let i = 0; i < 16; i++) {
    const x = r() * 1440, l = 120 + r() * 360, sw = (r() - .5) * 60;
    vines += `<path d="M${x.toFixed(0)} -10 Q${(x + sw).toFixed(0)} ${(l / 2).toFixed(0)} ${(x + sw / 3).toFixed(0)} ${l.toFixed(0)}" stroke="#0b2016" stroke-width="${(2 + r() * 3).toFixed(1)}" fill="none"/>`;
    for (let y = 30; y < l; y += 34 + r() * 30)
      vines += `<ellipse cx="${(x + sw * (y / l) * .6 + (r() < .5 ? -9 : 9)).toFixed(0)}" cy="${y.toFixed(0)}" rx="10" ry="4" transform="rotate(${(r() * 60 - 30).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" fill="#123826"/>`;
  }
  const frond = (x, y, a, len) => {
    let f = ''; const rad = a * Math.PI / 180, ex = x + Math.cos(rad) * len, ey = y + Math.sin(rad) * len;
    f += `<path d="M${x} ${y} Q${((x + ex) / 2).toFixed(0)} ${((y + ey) / 2 - 40).toFixed(0)} ${ex.toFixed(0)} ${ey.toFixed(0)}" stroke="#12301f" stroke-width="3" fill="none"/>`;
    for (let k = 1; k < 10; k++) {
      const px = x + (ex - x) * k / 10, py = y + (ey - y) * k / 10 - Math.sin(Math.PI * k / 10) * 40;
      f += `<ellipse cx="${px.toFixed(0)}" cy="${(py - 10).toFixed(0)}" rx="${(22 - k).toFixed(0)}" ry="6" transform="rotate(${(a - 60).toFixed(0)} ${px.toFixed(0)} ${py.toFixed(0)})"/><ellipse cx="${px.toFixed(0)}" cy="${(py + 8).toFixed(0)}" rx="${(22 - k).toFixed(0)}" ry="6" transform="rotate(${(a + 60).toFixed(0)} ${px.toFixed(0)} ${py.toFixed(0)})"/>`;
    }
    return f;
  };
  for (const [x, y, a, len] of [[40, 900, -70, 300], [60, 900, -40, 260], [20, 900, -100, 220], [1400, 900, -110, 300], [1380, 900, -140, 260], [1420, 900, -80, 220]])
    ferns += frond(x, y, a, len);
  // fallen log across the ravine
  const log = `<path d="M440 712 C600 700 780 698 960 696 L962 724 C780 728 600 730 442 738Z" fill="#2a1d12"/>
    <path d="M450 714 C600 704 780 702 950 700" stroke="#4a3522" stroke-width="4" fill="none" opacity=".8"/>
    <ellipse cx="961" cy="710" rx="9" ry="14" fill="#5a4129"/><ellipse cx="961" cy="710" rx="4" ry="7" fill="#2a1d12"/>
    <path d="M620 704 L600 670 L610 668 L630 702Z M820 700 L846 676 L852 682 L832 702Z" fill="#2a1d12"/>`;
  // heavy machine gun lying on the right bank: barrel, receiver, stock, bipod, ammo belt
  const gun = `<g fill="#0b0f0c">
      <rect x="1030" y="676" width="150" height="7" rx="3"/><rect x="1040" y="673" width="60" height="13" rx="4"/>
      <rect x="1170" y="664" width="84" height="26" rx="4"/><path d="M1254 668 L1320 676 L1322 698 L1254 690Z"/>
      <path d="M1210 690 L1206 712 L1218 712 L1222 690Z"/><path d="M1062 686 L1046 706 M1062 686 L1078 706" stroke="#0b0f0c" stroke-width="4"/>
      <rect x="1178" y="690" width="28" height="18" rx="2"/>
    </g>
    <rect x="1030" y="677" width="150" height="2" fill="#4a554e" opacity=".8"/><rect x="1172" y="666" width="80" height="3" fill="#4a554e" opacity=".7"/>
    <g fill="#8a7440">${Array.from({length: 9}, (_, i) => `<rect x="${1150 - i * 9}" y="${694 + Math.sin(i / 2) * 4}" width="4" height="10" rx="2"/>`).join('')}</g>`;
  return `${log}${gun}
    <rect y="600" width="1440" height="120" fill="#cfe0d4" opacity=".08"/>
    ${vines}<g fill="#1a4530">${ferns}</g>`;
}
function citySVG({fill, lights, density = .22}) {
  const r = rng(11); let x = -10, b = '', w = '';
  while (x < 1440) {
    const bw = 40 + r() * 70, bh = 90 + r() * 250, y = 700 - bh;
    b += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(bw - 4).toFixed(0)}" height="${(bh + 10).toFixed(0)}"/>`;
    if (r() < .3) b += `<rect x="${(x + bw / 2 - 3).toFixed(0)}" y="${(y - 26).toFixed(0)}" width="3" height="26"/>`;
    for (let wy = y + 14; wy < 690; wy += 18) for (let wx = x + 8; wx < x + bw - 14; wx += 14)
      if (r() < density) w += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="5" height="8" fill="${lights[Math.floor(r() * lights.length)]}"/>`;
    x += bw;
  }
  return `<g fill="${fill}">${b}</g><g opacity=".75">${w}</g>`;
}
function palmSVG(x, y, h, lean, c) {
  const tx = x + lean, ty = y - h, L = h * .55;
  let s = `<path d="M${x} ${y} Q${x + lean * .15} ${y - h * .55} ${tx} ${ty}" stroke="${c}" stroke-width="${(h * .045).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
  for (const a of [-175, -150, -125, -100, -80, -55, -30, -5]) {
    const rad = a * Math.PI / 180;
    const ex = tx + Math.cos(rad) * L, ey = ty + Math.sin(rad) * L * .5 + L * .5;
    const mx = (tx + ex) / 2, my = (ty + ey) / 2 - L * .32;
    s += `<path d="M${tx} ${ty} Q${mx.toFixed(0)} ${(my - 4).toFixed(0)} ${ex.toFixed(0)} ${ey.toFixed(0)} Q${mx.toFixed(0)} ${(my + 26).toFixed(0)} ${tx} ${ty}Z" fill="${c}"/>`;
  }
  return s;
}
function rainSVG(c) {
  const r = rng(23); let s = '';
  for (let i = 0; i < 160; i++) {
    const x = r() * 1500, y = r() * 900, l = 24 + r() * 40;
    s += `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x - l * .25).toFixed(0)}" y2="${(y + l).toFixed(0)}" stroke-opacity="${(r() * .5 + .2).toFixed(2)}"/>`;
  }
  return `<g stroke="${c}" stroke-width="1.4" stroke-linecap="round">${s}</g>`;
}
function glitterSVG(c, cx) {
  const r = rng(5); let s = '';
  for (let y = 648; y < 800; y += 7) {
    const spread = 30 + (y - 640) * 1.1;
    for (let k = 0; k < 3; k++) {
      const w = 10 + r() * 40, x = cx - spread / 2 + r() * spread;
      s += `<rect x="${x.toFixed(0)}" y="${y}" width="${w.toFixed(0)}" height="2" rx="1" opacity="${(r() * .5 + .3).toFixed(2)}"/>`;
    }
  }
  return `<g fill="${c}">${s}</g>`;
}
function auroraSVG(cols) {
  return `<defs><filter id="aublur" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="22"/></filter></defs>
    <g filter="url(#aublur)" opacity=".5">${cols.map((c, i) =>
      `<path d="M-50 ${210 + i * 45} C250 ${120 + i * 50} 520 ${300 + i * 30} 800 ${190 + i * 40} S1300 ${110 + i * 55} 1500 ${200 + i * 35}" stroke="${c}" stroke-width="${46 - i * 10}" fill="none"/>`).join('')}</g>`;
}
/* ---- Auto: the scene follows the day's energy, then settles into Night ---- */
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, f) => '#' + hexRGB(a).map((v, i) => Math.round(v + (hexRGB(b)[i] - v) * f).toString(16).padStart(2, '0')).join('');
const kf = (h, name, sky, sun, sunY, layers, starsA = 0) => ({h, name, sky, sun, sunY, layers, starsA});
const DAY_KEYS = [
  kf(0,    'Night',       NIGHT.sky, NIGHT.sun, NIGHT.sunY, NIGHT.layers, 1),
  kf(4.5,  'Night',       NIGHT.sky, NIGHT.sun, NIGHT.sunY, NIGHT.layers, 1),
  kf(5.5,  'Blue hour',   ['#0e1a3d','#2c4a7e','#7f9cc4'], '#e6ecf5', 560, ['#4a5f86','#2e3f63','#16213b'], .5),
  kf(6.5,  'Dawn',        DAWN.sky, DAWN.sun, 470, DAWN.layers),
  kf(7.75, 'Sunrise',     ['#f08a4b','#f9c26e','#fde9b3'], '#fff6d0', 400, ['#d39a6c','#a46a55','#5e3c40']),
  kf(9,    'Morning',     ['#5b9bd5','#9cc7e6','#e4f0f5'], '#ffffff', 300, ['#93b3c9','#5f86a6','#34536f']),
  kf(12.5, 'Midday',      ['#2f7fc1','#6fb3e0','#cdeaf3'], '#fffdf2', 170, ['#7fb39a','#4f8a6c','#25523d']),
  kf(15.5, 'Afternoon',   ['#5f95c4','#e9c08c','#f7e1b0'], '#fff1c4', 300, ['#b99a74','#8a6a4f','#4f3a2c']),
  kf(18,   'Golden hour', ['#e0785a','#f2a36f','#fbd29a'], '#ffe2b0', 470, ['#b8707a','#8a4a64','#4f2a45']),
  kf(19.5, 'Dusk',        DUSK.sky, DUSK.sun, 540, DUSK.layers, .35),
  kf(20.25,'Twilight',    ['#0f1640','#2b2d6e','#5a4f8f'], '#d9d4f0', 600, ['#3e3f78','#262857','#121433'], .7),
  kf(21,   'Night',       NIGHT.sky, NIGHT.sun, NIGHT.sunY, NIGHT.layers, 1),
  kf(24,   'Night',       NIGHT.sky, NIGHT.sun, NIGHT.sunY, NIGHT.layers, 1),
];
const hourOverride = parseFloat(new URLSearchParams(location.search).get('hour')); // e.g. ?hour=13.5 to preview
function currentHour() {
  if (!isNaN(hourOverride)) return ((hourOverride % 24) + 24) % 24;
  const d = new Date(); return d.getHours() + d.getMinutes() / 60;
}
function autoTheme(h) {
  let i = 0; while (DAY_KEYS[i + 1].h <= h && i < DAY_KEYS.length - 2) i++;
  const a = DAY_KEYS[i], b = DAY_KEYS[i + 1];
  let f = (h - a.h) / (b.h - a.h); f = f * f * (3 - 2 * f); // ease between moments
  return {
    name: f < .5 ? a.name : b.name,
    sky: a.sky.map((c, k) => mixHex(c, b.sky[k], f)),
    sun: mixHex(a.sun, b.sun, f),
    sunY: Math.round(a.sunY + (b.sunY - a.sunY) * f),
    layers: a.layers.map((c, k) => mixHex(c, b.layers[k], f)),
    starsA: a.starsA + (b.starsA - a.starsA) * f,
  };
}
let sceneMinute = -1;
function renderScene() {
  sceneMinute = Math.floor(currentHour() * 60);
  const t = S.auto ? autoTheme(currentHour()) : THEMES[S.theme % THEMES.length];
  const starsA = t.starsA != null ? t.starsA : (t.stars ? 1 : 0);
  const [far, mid, near] = t.layers;
  const snow = t.snow ? `<path d="M520 380 L470 420 L500 415 L520 430 L545 412 L575 420 Z M880 360 L830 400 L860 395 L880 410 L905 392 L935 400 Z M1240 400 L1200 430 L1225 426 L1240 438 L1260 424 L1285 430 Z" fill="${typeof t.snow === 'string' ? t.snow : '#f4f8fb'}" opacity=".9"/>` : '';
  const far_d = t.far || 'M0 560 L180 430 L330 520 L520 380 L700 500 L880 360 L1060 490 L1240 400 L1440 480 V900 H0Z';
  const mid_d = t.mid || 'M0 650 C200 560 340 640 480 590 C640 530 760 640 940 600 C1120 560 1260 620 1440 580 V900 H0Z';
  const near_d = t.near || (t.water
    ? 'M0 760 C200 748 400 772 640 758 C880 744 1080 770 1300 756 C1370 752 1410 754 1440 754 V900 H0Z'
    : 'M0 760 C240 700 420 780 640 740 C860 700 1040 780 1240 730 C1340 705 1400 720 1440 715 V900 H0Z');
  // outline only the ridge line (drop the closing V900 H0Z so the frame edges stay clean)
  const stroke = (k, d) => t.strokes ? `<path d="${d.replace(/ V900 H0Z$/, '')}" fill="none" stroke="${t.strokes[k]}" stroke-width="${t.strokeW || 2.5}" stroke-linejoin="round"/>` : '';
  const palms = t.palms ? palmSVG(150, 830, 330, 70, t.palms) + palmSVG(290, 840, 250, 40, t.palms) + palmSVG(1340, 835, 300, -60, t.palms) : '';
  $('#scene').innerHTML = `
  <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${t.sky[0]}"/><stop offset=".55" stop-color="${t.sky[1]}"/><stop offset="1" stop-color="${t.sky[2]}"/>
      </linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="${t.sun}" stop-opacity=".55"/><stop offset="1" stop-color="${t.sun}" stop-opacity="0"/></radialGradient>
      <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky[2]}" stop-opacity="0"/><stop offset="1" stop-color="${t.sky[2]}" stop-opacity=".35"/></linearGradient>
    </defs>
    <rect width="1440" height="900" fill="url(#sky)"/>
    ${starsA > 0.01 ? `<g opacity="${starsA.toFixed(2)}">${starsSVG}</g>` : ''}
    ${t.aurora ? auroraSVG(t.aurora) : ''}
    <circle cx="1060" cy="${t.sunY}" r="220" fill="url(#glow)"/>
    <circle cx="1060" cy="${t.sunY}" r="${Math.round(62 - 16 * starsA)}" fill="${t.sun}" opacity="${(.9 + .05 * starsA).toFixed(2)}"/>
    <path d="${far_d}" fill="${far}" opacity="${t.strokes ? 1 : .85}"/>${stroke(0, far_d)}
    ${snow}
    <rect y="400" width="1440" height="300" fill="url(#haze)"/>
    ${t.city ? citySVG(t.city) : ''}
    <path d="${mid_d}" fill="${mid}"/>${stroke(1, mid_d)}
    ${t.jungle ? jungleBack() : ''}
    ${t.glitter ? glitterSVG(t.sun, 1060) : ''}
    <path d="${near_d}" fill="${near}"/>${stroke(2, near_d)}
    ${palms}
    ${t.jungle ? jungleFront() : ''}
    ${t.rain ? rainSVG(t.rain) : ''}
    ${t.hud ? hudSVG(t.hud) : ''}
  </svg>`;
  setQuotes(!!t.quotes);
  $('#themeName').textContent = S.auto ? `Auto · ${t.name}` : t.name;
  $('#themeBtn').title = S.auto ? 'follows the time of day — click for fixed backgrounds' : 'next background';
}

/* ================= Clock & greeting ================= */
function tick() {
  const d = new Date(); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
  const c = $('#clock');
  if (S.auto && Math.floor(currentHour() * 60) !== sceneMinute) renderScene();
  if (S.h24) c.textContent = `${String(h).padStart(2,'0')}:${m}`;
  else {
    const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    c.innerHTML = `${h}:${m}<span class="ampm">${ap}</span>`;
  }
  const hr = d.getHours();
  $('#date').textContent = d.toLocaleDateString(undefined, {weekday:'long', month:'long', day:'numeric'});
}

/* ================= Rendering ================= */
function visibleTasks() {
  return S.tasks.filter(t =>
    (S.cat === 'all' || t.cat === S.cat) &&
    (S.status === 'all' || (S.status === 'done' ? t.done : !t.done)));
}

function renderPills() {
  const p = $('#pills'); p.innerHTML = '';
  const count = id => S.tasks.filter(t => !t.done && (id === 'all' || t.cat === id)).length;
  const mk = (id, name) => {
    const b = el('button', {class: 'pill' + (S.cat === id ? ' on' : ''), role: 'tab', dataset: {id},
      title: id === 'all' ? 'all tasks' : 'double-click to rename'},
      name, el('span', {class: 'n', textContent: count(id) || ''}));
    b.addEventListener('click', () => { S.cat = id; save(); render(); $('#newTask').focus(); });
    if (id !== 'all') b.addEventListener('dblclick', () => pillRename(b, id));
    return b;
  };
  p.append(mk('all', 'All'));
  S.cats.forEach(c => p.append(mk(c.id, c.name)));
  const add = el('button', {class: 'pill add', title: 'new category', textContent: '+'});
  add.addEventListener('click', () => pillCreate(add));
  p.append(add);
}

function pillInput(replaceEl, value, onDone) {
  const inp = el('input', {class: 'pill-input', value});
  replaceEl.replaceWith(inp); inp.focus(); inp.select();
  let finished = false;
  const finish = ok => { if (finished) return; finished = true; onDone(ok ? inp.value.trim() : null); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
}
function pillCreate(btn) {
  pillInput(btn, '', name => {
    if (name) { const c = createCat(name); if (c) S.cat = c.id; }
    save(); render();
  });
}
function pillRename(btn, id) {
  pillInput(btn, catName(id), name => { if (name) renameCat(id, name); save(); render(); });
}

function render() {
  renderPills();
  document.querySelectorAll('#statusSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === S.status));
  const inCat = S.cat !== 'all' ? catName(S.cat) : null;
  $('#newTask').placeholder = inCat ? `Add to ${inCat}…` : 'Add a task…';
  document.body.classList.toggle('docked', S.docked);

  const list = $('#list'); list.innerHTML = '';
  const vis = visibleTasks();
  if (!vis.length) {
    const msg = S.status === 'done' ? 'No completed tasks yet.' : S.status === 'active' && S.tasks.some(t => t.done && (S.cat === 'all' || t.cat === S.cat)) ? 'All done. Nice work. ✨' : 'Nothing here yet — add a task above.';
    list.append(el('li', {class: 'empty', textContent: msg}));
  }
  vis.forEach(t => list.append(renderTask(t)));

  const scoped = S.tasks.filter(t => S.cat === 'all' || t.cat === S.cat);
  const left = scoped.filter(t => !t.done).length, done = scoped.length - left;
  $('#countLabel').textContent = `${left} left${done ? ` · ${done} done` : ''}`;
  $('#clearDone').style.visibility = done ? 'visible' : 'hidden';
}

function catSelect(t) {
  const sel = el('select', {class: 'catsel', title: 'change category'});
  sel.append(el('option', {value: '', textContent: 'no category'}));
  S.cats.forEach(c => sel.append(el('option', {value: c.id, textContent: c.name})));
  sel.value = t.cat || '';
  sel.addEventListener('change', () => { t.cat = sel.value || null; save(); render(); focusTask(t.id); });
  sel.addEventListener('keydown', e => e.stopPropagation());
  return sel;
}

function renderTask(t) {
  const li = el('li', {class: 'task' + (t.done ? ' done' : '') + (t.text.includes('\n') ? ' multi' : ''), tabIndex: 0, draggable: true, dataset: {id: t.id}});
  const cb = el('input', {type: 'checkbox', class: 'check', checked: t.done, title: 'mark done'});
  cb.addEventListener('change', () => { t.done = cb.checked; save(); setTimeout(() => { render(); }, t.done && S.status === 'active' ? 250 : 0); });
  const text = richText(el('span', {class: 'ttext'}), t.text);
  text.addEventListener('dblclick', () => startEdit(li, t));

  li.append(el('span', {class: 'grip', textContent: '⋮⋮', title: 'drag to reorder'}), cb, text);
  if (S.cat === 'all' && t.cat) li.append(el('span', {class: 'badge', textContent: catName(t.cat)}));

  const editBtn = el('button', {class: 'icon-btn', title: 'edit (enter)'}, svgIcon(ICON_EDIT));
  editBtn.addEventListener('click', () => startEdit(li, t));
  const delBtn = el('button', {class: 'icon-btn del', title: 'delete (del)'}, svgIcon(ICON_X));
  delBtn.addEventListener('click', () => deleteTask(t.id));
  li.append(el('div', {class: 'actions'}, catSelect(t), editBtn, delBtn));

  li.addEventListener('keydown', e => onTaskKey(e, li, t));
  attachDrag(li, t);
  return li;
}

function focusTask(id) {
  const n = document.querySelector(`.task[data-id="${CSS.escape(id)}"]`);
  if (n) n.focus();
}

/* ================= Task CRUD ================= */
function cleanLine(line) {
  const m = line.match(/^\s*(?:[-*•+–]\s+)?(?:\[([ xX]?)\]\s*)?(?:\d+[.)]\s+)?([\s\S]*)$/);
  return {text: (m ? m[2] : line).trim(), done: !!(m && m[1] && m[1].trim())};
}
function addTasks(lines) {
  const cat = S.cat === 'all' ? null : S.cat;
  const items = lines.map(cleanLine).filter(x => x.text);
  items.forEach(x => S.tasks.push({id: uid(), text: x.text, done: x.done, cat, created: Date.now()}));
  if (items.length && S.status === 'done') S.status = 'active';
  save(); render();
  return items.length;
}
function deleteTask(id) {
  const i = S.tasks.findIndex(t => t.id === id); if (i < 0) return;
  const vis = visibleTasks(); const vi = vis.findIndex(t => t.id === id);
  const next = vis[vi + 1] || vis[vi - 1];
  S.tasks.splice(i, 1); save(); render();
  if (next) focusTask(next.id);
}
function startEdit(li, t) {
  if (li.classList.contains('editing')) return;
  li.classList.add('editing', 'multi'); li.draggable = false;
  const text = li.querySelector('.ttext');
  const inp = el('textarea', {class: 'edit-input', value: t.text, rows: 1});
  text.replaceWith(inp); autoGrow(inp); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  inp.addEventListener('input', () => autoGrow(inp));
  let done = false;
  const finish = ok => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v) t.text = v;
    save(); render(); focusTask(t.id);
  };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => setTimeout(() => {
    if (!li.contains(document.activeElement)) finish(true);
  }, 0));
}
function moveTask(t, dir) {
  const vis = visibleTasks(); const vi = vis.findIndex(x => x.id === t.id);
  const other = vis[vi + dir]; if (!other) return;
  const a = S.tasks.indexOf(t), b = S.tasks.indexOf(other);
  S.tasks.splice(a, 1);
  const nb = S.tasks.indexOf(other);
  S.tasks.splice(dir > 0 ? nb + 1 : nb, 0, t);
  save(); render(); focusTask(t.id);
}
function onTaskKey(e, li, t) {
  if (e.target !== li) return;
  const vis = visibleTasks(); const vi = vis.findIndex(x => x.id === t.id);
  if ((e.altKey || e.metaKey) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault(); moveTask(t, e.key === 'ArrowUp' ? -1 : 1);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    const n = vis[vi + (e.key === 'ArrowUp' ? -1 : 1)];
    if (n) focusTask(n.id); else if (e.key === 'ArrowUp') $('#newTask').focus();
  } else if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault(); startEdit(li, t);
  } else if (e.key === ' ') {
    e.preventDefault(); t.done = !t.done; save(); render(); focusTask(t.id);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault(); deleteTask(t.id);
  }
}

/* ---- drag & drop ---- */
let dragId = null;
function attachDrag(li, t) {
  li.addEventListener('dragstart', e => {
    dragId = t.id; li.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', t.text); } catch (_) {}
  });
  li.addEventListener('dragend', () => { dragId = null; clearDropMarks(); li.classList.remove('dragging'); });
  li.addEventListener('dragover', e => {
    if (!dragId || dragId === t.id) return;
    e.preventDefault();
    const r = li.getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2;
    clearDropMarks(); li.classList.add(after ? 'drop-after' : 'drop-before');
  });
  li.addEventListener('drop', e => {
    if (!dragId || dragId === t.id) return;
    e.preventDefault();
    const after = li.classList.contains('drop-after');
    const moving = S.tasks.find(x => x.id === dragId);
    S.tasks.splice(S.tasks.indexOf(moving), 1);
    const ti = S.tasks.indexOf(t);
    S.tasks.splice(after ? ti + 1 : ti, 0, moving);
    dragId = null; save(); render();
  });
}
function clearDropMarks() { document.querySelectorAll('.drop-before,.drop-after').forEach(n => n.classList.remove('drop-before', 'drop-after')); }

/* ================= Category CRUD ================= */
function createCat(name) {
  name = name.trim(); if (!name) return null;
  if (S.cats.some(c => c.name.toLowerCase() === name.toLowerCase())) { toast(`“${name}” already exists`); return null; }
  const c = {id: uid(), name}; S.cats.push(c); return c;
}
function renameCat(id, name) {
  const c = S.cats.find(x => x.id === id); if (c && name.trim()) c.name = name.trim();
}
function deleteCat(id) {
  const c = S.cats.find(x => x.id === id); if (!c) return;
  const n = S.tasks.filter(t => t.cat === id).length;
  if (!confirm(`delete category “${c.name.toLowerCase()}”?${n ? `\n${n} task${n > 1 ? 's' : ''} in it will also be deleted.` : ''}`)) return;
  S.cats = S.cats.filter(x => x.id !== id);
  S.tasks = S.tasks.filter(t => t.cat !== id);
  if (S.cat === id) S.cat = 'all';
  save(); render(); renderCatRows();
}
function renderCatRows() {
  const box = $('#catRows'); box.innerHTML = '';
  if (!S.cats.length) box.append(el('p', {textContent: 'No categories yet.'}));
  S.cats.forEach((c, i) => {
    const inp = el('input', {value: c.name, 'aria-label': 'Category name'});
    inp.addEventListener('change', () => { if (inp.value.trim()) { renameCat(c.id, inp.value); save(); render(); } else inp.value = c.name; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    const n = S.tasks.filter(t => t.cat === c.id).length;
    const up = el('button', {class: 'icon-btn', title: 'move up', disabled: i === 0}, svgIcon('<path d="M6 15l6-6 6 6"/>'));
    up.addEventListener('click', () => { S.cats.splice(i - 1, 0, S.cats.splice(i, 1)[0]); save(); render(); renderCatRows(); });
    const del = el('button', {class: 'icon-btn del', title: 'delete category'}, svgIcon(ICON_X));
    del.addEventListener('click', () => deleteCat(c.id));
    box.append(el('div', {class: 'cat-row'}, inp, el('span', {class: 'count', textContent: `${n} task${n === 1 ? '' : 's'}`}), up, del));
  });
}

/* ================= Modals ================= */
function openModal(id) {
  const m = $(id); m.classList.add('open');
  const f = m.querySelector('input,textarea,button:not([data-close])'); if (f) setTimeout(() => f.focus(), 30);
}
function closeModals() { document.querySelectorAll('.modal-bg.open').forEach(m => m.classList.remove('open')); }
document.querySelectorAll('.modal-bg').forEach(m => {
  m.addEventListener('mousedown', e => { if (e.target === m) closeModals(); });
  m.querySelector('[data-close]').addEventListener('click', closeModals);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.querySelector('.modal-bg.open')) { closeModals(); return; }
  // "/" or "n" to jump to the input
  const tag = (document.activeElement || {}).tagName;
  if ((e.key === '/' || e.key === 'n') && !e.metaKey && !e.ctrlKey && !['INPUT','TEXTAREA','SELECT'].includes(tag) && !document.activeElement.isContentEditable && !document.querySelector('.modal-bg.open')) {
    e.preventDefault(); $('#newTask').focus();
  }
});

/* ================= Wiring ================= */
const newTask = $('#newTask');
newTask.addEventListener('input', () => autoGrow(newTask));
let shiftHeld = false;
newTask.addEventListener('keydown', e => {
  shiftHeld = e.shiftKey;
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (newTask.value.trim()) { addTasks([newTask.value]); newTask.value = ''; autoGrow(newTask); }
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault(); openLinkPop();
  } else if (e.key === 'ArrowDown' && !newTask.value.slice(newTask.selectionEnd).includes('\n')) {
    const v = visibleTasks(); if (v.length) { e.preventDefault(); focusTask(v[0].id); }
  } else if (e.key === 'Escape') newTask.blur();
});
newTask.addEventListener('keyup', e => { shiftHeld = e.shiftKey; });
newTask.addEventListener('paste', e => {
  const txt = (e.clipboardData || window.clipboardData).getData('text');
  if (shiftHeld || !/\r?\n/.test(txt.trim())) return; // single line, or ⌘⇧V → paste as one entry
  e.preventDefault();
  const lines = txt.split(/\r?\n/);
  if (newTask.value.trim()) lines.unshift(newTask.value);
  const n = addTasks(lines); newTask.value = ''; autoGrow(newTask);
  const where = S.cat === 'all' ? '' : ` to ${catName(S.cat)}`;
  toast(`Added ${n} task${n === 1 ? '' : 's'}${where}`);
});

/* link popover: inserts [name](url) at the cursor */
const linkPop = $('#linkPop'), linkName = $('#linkName'), linkUrl = $('#linkUrl'), linkBtn = $('#linkBtn');
let linkSel = [0, 0];
function openLinkPop() {
  linkSel = [newTask.selectionStart, newTask.selectionEnd];
  linkName.value = newTask.value.slice(...linkSel).trim();
  linkUrl.value = '';
  linkPop.hidden = false; linkBtn.classList.add('on');
  (linkName.value ? linkUrl : linkName).focus();
}
function closeLinkPop(refocus) {
  linkPop.hidden = true; linkBtn.classList.remove('on');
  if (refocus) newTask.focus();
}
function insertLink() {
  const url = linkUrl.value.trim().replace(/\s/g, '%20').replace(/\)/g, '%29');
  if (!url) return linkUrl.focus();
  const name = linkName.value.replace(/[\[\]\n]/g, ' ').trim();
  const md = name ? `[${name}](${url})` : url;
  const v = newTask.value, [a, b] = linkSel;
  const pre = v.slice(0, a), post = v.slice(b);
  const pad = pre && !/\s$/.test(pre) ? ' ' : '';
  newTask.value = pre + pad + md + (post && !/^\s/.test(post) ? ' ' : '') + post;
  const caret = (pre + pad + md).length;
  closeLinkPop(true); newTask.setSelectionRange(caret, caret); autoGrow(newTask);
}
linkBtn.addEventListener('mousedown', e => e.preventDefault()); // keep the textarea selection
linkBtn.addEventListener('click', () => linkPop.hidden ? openLinkPop() : closeLinkPop(true));
[linkName, linkUrl].forEach(i => i.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); insertLink(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeLinkPop(true); }
}));
$('#linkAdd').addEventListener('click', insertLink);

$('#statusSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.status = b.dataset.s; save(); render();
});
$('#clearDone').addEventListener('click', () => {
  const before = S.tasks.length;
  S.tasks = S.tasks.filter(t => !(t.done && (S.cat === 'all' || t.cat === S.cat)));
  const n = before - S.tasks.length; save(); render();
  if (n) toast(`Cleared ${n} completed task${n === 1 ? '' : 's'}`);
});
$('#copyBtn').addEventListener('click', async () => {
  const vis = visibleTasks();
  if (!vis.length) return toast('Nothing to copy');
  let md;
  if (S.cat === 'all' && S.cats.length) {
    const groups = new Map();
    vis.forEach(t => { const k = t.cat || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
    const order = [...S.cats.map(c => c.id), ''].filter(k => groups.has(k));
    md = order.map(k => (groups.size > 1 || k ? `### ${k ? catName(k) : 'Uncategorized'}\n` : '') +
      groups.get(k).map(t => `- [${t.done ? 'x' : ' '}] ${t.text.replace(/\n/g, '\n  ')}`).join('\n')).join('\n\n');
  } else md = vis.map(t => `- [${t.done ? 'x' : ' '}] ${t.text.replace(/\n/g, '\n  ')}`).join('\n');
  toast(await copyText(md) ? `Copied ${vis.length} task${vis.length === 1 ? '' : 's'} as Markdown` : 'Copy failed');
});
$('#catsBtn').addEventListener('click', () => { renderCatRows(); openModal('#catsModal'); });
$('#addCatBtn').addEventListener('click', () => {
  const inp = $('#newCat'); if (createCat(inp.value)) { inp.value = ''; save(); render(); renderCatRows(); }
  inp.focus();
});
$('#newCat').addEventListener('keydown', e => { if (e.key === 'Enter') $('#addCatBtn').click(); });
$('#dockBtn').addEventListener('click', () => { S.docked = !S.docked; save(); render(); });
$('#themeBtn').addEventListener('click', () => {
  // Auto → Alpine → … → Terminator → Auto (order follows THEMES)
  if (S.auto) { S.auto = false; S.theme = 0; }
  else if (S.theme >= THEMES.length - 1) S.auto = true;
  else S.theme++;
  save(); renderScene();
});
$('#clock').addEventListener('click', () => { S.h24 = !S.h24; save(); tick(); });

/* clean view: card and panels slide out, only the scene stays (not saved: a new tab starts normal) */
let idleTimer = 0;
function setClean(on) {
  document.body.classList.toggle('clean', on);
  document.body.classList.remove('idle');
  $('#cleanLabel').textContent = on ? 'Show' : 'Clean';
  $('#cleanBtn').title = on ? 'bring everything back ( \\ or esc )' : 'clean view: show only the background ( \\ )';
  $('#cleanBtn').classList.toggle('on', on);
  if (on && document.activeElement) document.activeElement.blur();
  clearTimeout(idleTimer);
  if (on) idleTimer = setTimeout(() => document.body.classList.add('idle'), 2500);
}
$('#cleanBtn').addEventListener('click', () => setClean(!document.body.classList.contains('clean')));
document.addEventListener('mousemove', () => {
  if (!document.body.classList.contains('clean')) return;
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 2500);
});
document.addEventListener('keydown', e => {
  const a = document.activeElement || {};
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.modal-bg.open')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable) return;
  const clean = document.body.classList.contains('clean');
  if (e.key === '\\' || (clean && e.key === 'Escape')) { e.preventDefault(); e.stopImmediatePropagation(); setClean(!clean); }
  else if (clean && ['[', ']', '/', 'n', 'p'].includes(e.key)) { setClean(false); } // other shortcuts bring the page back first
}, true);

/* backup */
$('#backupBtn').addEventListener('click', () => {
  $('#backupText').value = JSON.stringify({app: 'momentum-todo', version: 1, exported: new Date().toISOString(), data: S}, null, 2);
  openModal('#backupModal');
});
$('#bCopy').addEventListener('click', async () => toast(await copyText($('#backupText').value) ? 'Backup JSON copied' : 'Copy failed'));
$('#bDownload').addEventListener('click', () => {
  const blob = new Blob([$('#backupText').value], {type: 'application/json'});
  const a = el('a', {href: URL.createObjectURL(blob), download: `momentum-todo-${new Date().toISOString().slice(0, 10)}.json`});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#bFile').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  $('#backupText').value = await f.text(); e.target.value = '';
  toast('File loaded — click Restore to apply');
});
$('#bRestore').addEventListener('click', () => {
  let parsed;
  try { parsed = JSON.parse($('#backupText').value); } catch (err) { return toast('That isn’t valid JSON'); }
  const data = parsed && parsed.data ? parsed.data : parsed;
  if (!data || !Array.isArray(data.tasks)) return toast('No tasks found in that backup');
  if (!confirm(`replace all current data with this backup (${data.tasks.length} tasks)?`)) return;
  S = normalize(data); save();
  renderScene(); tick(); render(); closeModals(); toast('Backup restored');
});

/* sync across tabs */
window.addEventListener('storage', e => {
  if (e.key !== KEY) return;
  if (document.querySelector('.task.editing')) return;
  S = load(); renderScene(); tick(); render();
});

/* ================= Boot ================= */
renderScene(); tick(); render();
setInterval(tick, 1000);
newTask.focus();
})();
